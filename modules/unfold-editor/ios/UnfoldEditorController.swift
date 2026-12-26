import UIKit
import Proton

/// Controller that owns a Proton `EditorView` and its surrounding UI (scripture
/// chip strip above, line decoration overlay behind the text). Bridged
/// analogue of the spike's `EditorViewController` — UIViewController wrapper
/// removed so the view hierarchy can be hosted directly inside an `ExpoView`.
///
/// Host responsibilities:
///   - Register fonts via `UnfoldEditorFontLoader.registerIfNeeded()` before
///     instantiating this controller (so `UnfoldFonts` lookups resolve).
///   - Add `rootView` as a subview and forward `layoutSubviews` /
///     `traitCollectionDidChange` so content tracks its container.
///   - Hook `onChangeHtml` / `onScriptureRefs` / `onFocus` / `onBlur` /
///     `onEditorSelectionChange` to `EventDispatcher` instances on the Expo View.
final class UnfoldEditorController: NSObject, EditorViewDelegate, UIGestureRecognizerDelegate {

  // MARK: - Public surface

  /// The view that the host should add to its hierarchy.
  let rootView: UIView

  /// Called after each text edit, at most every 200ms (§10.B.5).
  var onChangeHtml: ((String) -> Void)?

  /// Called after each text edit (same debounce window). Passes the list of
  /// currently-detected scripture references.
  var onScriptureRefs: (([ScriptureRef]) -> Void)?
  var onScripturePress: ((ScriptureRef) -> Void)?

  var onFocus: (() -> Void)?
  var onBlur: (() -> Void)?
  var onEditorSelectionChange: (([String: Any]) -> Void)?

  // MARK: - Private state

  private let editor: EditorView
  private let chipStrip = ScriptureChipStrip()
  private let lineDecorationOverlay = LineDecorationOverlay()
  private let formattingProvider = UnfoldListFormattingProvider()
  private var checklistTapGesture: UITapGestureRecognizer?

  /// Width of the leftmost zone reserved for checklist marker taps. Matches
  /// the indent used by the list formatting provider.
  private static let checklistMarkerHitZone: CGFloat = 32

  private var scrollObservation: NSKeyValueObservation?
  private var changeDebounceTimer: DispatchSourceTimer?
  private let changeDebounceQueue = DispatchQueue(
    label: "com.unfold.editor.change-debounce")

  private static let changeDebounceInterval: DispatchTimeInterval = .milliseconds(200)

  /// Someone who never pauses still has their words sent this often. Until
  /// they are, a crash would take them.
  private static let changeMaxWait: DispatchTimeInterval = .milliseconds(600)

  /// When the oldest typing not yet sent must go out.
  private var changeDeadline: DispatchTime?

  /// Tracks the keyboard appearance set by the JS prop so we can re-apply
  /// it after block-type changes (UIKit may reset it when font attributes change).
  private var currentKeyboardAppearance: UIKeyboardAppearance = .default

  /// Height of the React Native formatting toolbar that visually sits above the
  /// iOS keyboard. The native editor itself only knows the keyboard's top edge,
  /// so RN passes this extra occlusion height down explicitly.
  private var keyboardToolbarHeight: CGFloat = 0

  /// Extra bottom inset for app chrome that overlays the native editor host view
  /// without affecting keyboard toolbar semantics (for example the custom tab bar
  /// while a note is in read mode).
  private var bottomOverlayInset: CGFloat = 0

  /// Coalesces repeated caret-visibility requests from text + selection changes
  /// into a single main-runloop scroll correction.
  private var hasPendingCaretVisibilityUpdate = false

  /// When true, a text edit changed content/selection and we should wait for
  /// Proton/TextKit layout to finish before performing the next caret-visibility
  /// correction. This avoids auto-scrolling once on stale geometry and then
  /// correcting again a moment later near the overflow boundary.
  private var needsCaretVisibilityAfterLayout = false

  /// Selection-change throttle state. 16ms (≈60fps) cap so rapid drag
  /// selections don't saturate the JS bridge.
  private var lastSelectionEmitTime: CFTimeInterval = 0
  private var selectionThrottleWorkItem: DispatchWorkItem?
  private static let selectionThrottleInterval: CFTimeInterval = 0.016

  // MARK: - Init

  /// Observes `willResignActiveNotification` to flush unsaved content.
  private var resignActiveObserver: NSObjectProtocol?

  override init() {
    self.rootView = UIView()
    self.editor = EditorView()
    super.init()

    // Flush any pending debounced HTML on app background. Without this,
    // a keystroke within 200ms of backgrounding would be lost because the
    // debounce timer hasn't fired yet.
    resignActiveObserver = NotificationCenter.default.addObserver(
      forName: UIApplication.willResignActiveNotification,
      object: nil,
      queue: .main
    ) { [weak self] _ in
      self?.flushPendingHtml()
    }

    rootView.backgroundColor = UnfoldColors.background
    rootView.translatesAutoresizingMaskIntoConstraints = false

    chipStrip.translatesAutoresizingMaskIntoConstraints = false
    chipStrip.onChipTap = { [weak self] ref in
      self?.onScripturePress?(ref)
    }
    rootView.addSubview(chipStrip)

    editor.translatesAutoresizingMaskIntoConstraints = false
    editor.backgroundColor = UnfoldColors.background
    editor.tintColor = UnfoldColors.accent
    // The font of the first words of a new note. Proton's own is the system
    // font a size larger, which reads as a small heading once it is bold.
    editor.font = UnfoldFonts.body()
    editor.listFormattingProvider = formattingProvider
    editor.registerProcessor(ListTextProcessor())
    editor.delegate = self
    // Don't let vertical drags auto-dismiss the keyboard — same rule as
    // the spike so toolbar interactions don't accidentally kill focus.
    editor.scrollView.keyboardDismissMode = .none
    editor.accessibilityLabel = "Note body"
    editor.accessibilityHint = "Shows the note body"
    // Apple Notes-style rubber-band scroll — always draggable even when
    // content is shorter than viewport, so the canvas feels like a real
    // document surface in both edit and view mode.
    //
    // Proton's `AutogrowingTextView.recalculateHeight()` dynamically toggles
    // `isScrollEnabled=false` whenever content fits inside bounds, which
    // silently kills `alwaysBounceVertical`. Setting `maxHeight = .infinite`
    // short-circuits that recalculation so scrolling stays enabled regardless
    // of content length — we already manage height via autolayout constraints
    // (chipStrip.bottom → editor.top → keyboardLayoutGuide.top).
    editor.maxHeight = .infinite
    editor.scrollView.isScrollEnabled = true
    editor.scrollView.alwaysBounceVertical = true
    rootView.addSubview(editor)

    NSLayoutConstraint.activate([
      chipStrip.topAnchor.constraint(equalTo: rootView.topAnchor),
      chipStrip.leadingAnchor.constraint(equalTo: rootView.leadingAnchor),
      chipStrip.trailingAnchor.constraint(equalTo: rootView.trailingAnchor),
      // Height is managed internally by ScriptureChipStrip (0 when empty, 36 with chips).

      editor.topAnchor.constraint(equalTo: chipStrip.bottomAnchor, constant: 4),
      editor.leadingAnchor.constraint(equalTo: rootView.leadingAnchor, constant: 16),
      editor.trailingAnchor.constraint(equalTo: rootView.trailingAnchor, constant: -16),
      // iOS-native keyboard avoidance via UIView.keyboardLayoutGuide.
      // Follows the keyboard's top edge when shown and the safe-area bottom
      // when hidden, so the editor's bottom is always the correct anchor
      // point for the caret — no manual observers required.
      editor.bottomAnchor.constraint(equalTo: rootView.keyboardLayoutGuide.topAnchor, constant: -8),
    ])

    // Decoration overlay — lives INSIDE the editor's scroll view so it
    // scrolls with the content naturally, but it must stay non-interactive in
    // the RN/Expo host so UIKit's own UITextInteraction keeps ownership of
    // long-press-drag selection. Checklist taps are handled by a gated tap
    // recognizer on the editor instead.
    lineDecorationOverlay.editor = editor
    editor.scrollView.addSubview(lineDecorationOverlay)

    let checklistTap = UITapGestureRecognizer(
      target: self,
      action: #selector(handleChecklistMarkerTap(_:)))
    checklistTap.delegate = self
    editor.addGestureRecognizer(checklistTap)
    checklistTapGesture = checklistTap

    // Observe scroll changes so the overlay redraws when the user scrolls
    scrollObservation = editor.scrollView.observe(
      \.contentOffset, options: [.new]
    ) { [weak self] _, _ in
      self?.lineDecorationOverlay.invalidate()
    }

    // Ensure chip strip renders above the editor in z-order
    rootView.bringSubviewToFront(chipStrip)
    refreshEditorAccessibility()
  }

  deinit {
    scrollObservation?.invalidate()
    scrollObservation = nil
    if let observer = resignActiveObserver {
      NotificationCenter.default.removeObserver(observer)
    }
    changeDebounceTimer?.cancel()
    changeDebounceTimer = nil
    selectionThrottleWorkItem?.cancel()
    selectionThrottleWorkItem = nil
  }

  // MARK: - Host hooks

  /// Called from the ExpoView's `layoutSubviews`. Keeps the decoration overlay
  /// matching the scroll view content size.
  func hostDidLayout() {
    layoutOverlay()
  }

  /// Called from the ExpoView's `traitCollectionDidChange`. Re-renders any
  /// theme-sensitive image placeholders.
  func hostTraitCollectionDidChange() {
    redrawPlaceholderAttachments()
  }

  // MARK: - Public commands

  /// Loads an HTML string into the editor. Preserves the editor's existing
  /// selection if one was set (currently always 0,0 on first load).
  func loadHtml(_ html: String) {
    guard !html.isEmpty else {
      editor.attributedText = NSAttributedString()
      refreshScriptureChips()
      refreshEditorAccessibility()
      return
    }
    let decoded = HtmlDecoder.decode(html)
    editor.attributedText = decoded
    refreshScriptureChips()
    refreshEditorAccessibility()
    DispatchQueue.main.async { [weak self] in
      self?.layoutOverlay()
    }
  }

  /// Encodes the current editor content to HTML. Main-thread only.
  func getHtml() -> String {
    HtmlEncoder.encode(editor.attributedText)
  }

  @discardableResult
  func focus() -> Bool {
    editor.becomeFirstResponder()
  }

  @discardableResult
  func blur() -> Bool {
    editor.resignFocus()
    return !editor.isFirstResponder()
  }

  /// Returns the current formatting state at the cursor / selection start.
  /// Used by JS for initial mount state and post-command toolbar refresh.
  func getSelectionState() -> [String: Any] {
    HtmlEncoder.querySelectionState(
      in: editor.attributedText,
      selectedRange: editor.selectedRange,
      typingAttributes: editor.typingAttributes)
  }

  // MARK: - Public commands — text formatting

  func toggleBold() {
    BoldCommand().execute(on: editor)
    scheduleHtmlEmit()
    refreshSelectionState()
  }

  func toggleItalic() {
    ItalicsCommand().execute(on: editor)
    scheduleHtmlEmit()
    refreshSelectionState()
  }

  func toggleUnderline() {
    toggleLine(.underlineStyle)
    scheduleHtmlEmit()
    refreshSelectionState()
  }

  func toggleStrikethrough() {
    toggleLine(.strikethroughStyle)
    scheduleHtmlEmit()
    refreshSelectionState()
  }

  /// Underlines or strikes the selection, or stops doing so, going by its
  /// first character as bold and italic do. Proton's own command turns every
  /// run around by itself, so a mixed selection never ends up all one way.
  private func toggleLine(_ key: NSAttributedString.Key) {
    let selection = editor.selectedRange
    let current = selection.length > 0
      ? editor.attributedText.attributes(at: selection.location, effectiveRange: nil)
      : editor.typingAttributes
    // The line under a link is the link's own.
    let isLinkLine = key == .underlineStyle && current[.link] != nil
    let isOn = !isLinkLine && (current[key] as? Int ?? 0) != 0
    if selection.length > 0 {
      if isOn {
        editor.removeAttribute(key, at: selection)
      } else {
        editor.addAttribute(key, value: NSUnderlineStyle.single.rawValue, at: selection)
      }
      return
    }
    var typing = editor.typingAttributes
    if isOn {
      typing.removeValue(forKey: key)
    } else {
      typing[key] = NSUnderlineStyle.single.rawValue
    }
    editor.typingAttributes = typing
  }

  // MARK: - Public commands — inline insertion

  /// Inserts a hyperlink at the current selection. Behavior:
  /// - Invalid URL (empty, or `URL(string:)` returns nil) → no-op.
  /// - Non-empty selection → wraps the selected text in the link attribute.
  /// - Empty selection → inserts the URL string as display text, wrapped in
  ///   the link attribute, and advances the cursor past it.
  ///
  /// The HtmlEncoder already handles `.link` attributes by emitting
  /// `<a href="...">`, and suppresses the visual underline when serializing
  /// (links render underlined by convention but the `<u>` is implicit).
  func insertLink(_ url: String) {
    guard !url.isEmpty, let linkURL = URL(string: url) else { return }
    let selectedRange = editor.selectedRange
    if selectedRange.length > 0 {
      editor.addAttributes([
        .link: linkURL,
        .foregroundColor: UnfoldColors.accent,
        .underlineStyle: NSUnderlineStyle.single.rawValue,
        .underlineColor: UnfoldColors.accent,
      ], at: selectedRange)
    } else {
      let display = NSAttributedString(string: url, attributes: [
        .link: linkURL,
        .font: UnfoldFonts.body(),
        .foregroundColor: UnfoldColors.accent,
        .underlineStyle: NSUnderlineStyle.single.rawValue,
        .underlineColor: UnfoldColors.accent,
      ])
      editor.replaceCharacters(in: selectedRange, with: display)
      let newCursor = NSRange(
        location: selectedRange.location + display.length,
        length: 0)
      editor.selectedRange = newCursor
    }
    scheduleHtmlEmit()
  }

  /// Inserts a scripture blockquote at the active selection and leaves the
  /// caret in the trailing empty body paragraph so the user can keep typing in
  /// place.
  func insertScripture(reference: String, text: String) {
    let escapedReference = Self.escapeHTML(reference)
    let escapedText = Self.escapeHTML(text.replacingOccurrences(of: "\n", with: " "))
    let html = "<blockquote><p>\(escapedText)</p><p>\u{2014} \(escapedReference)</p></blockquote><p></p>"
    let attributed = HtmlDecoder.decode(html)
    let selectedRange = editor.selectedRange
    editor.replaceCharacters(in: selectedRange, with: attributed)
    editor.selectedRange = NSRange(location: selectedRange.location + attributed.length, length: 0)
    editor.typingAttributes = blockTypeAttributes("p")
    refreshScriptureChips()
    lineDecorationOverlay.invalidate()
    needsCaretVisibilityAfterLayout = true
    scheduleHtmlEmit()
    refreshSelectionState()
  }

  // MARK: - Public setters — declarative props

  /// Sets the empty-state placeholder. Pass `nil` (or an empty string from
  /// JS) to clear. Styling matches the body-muted text color so the hint
  /// doesn't compete with real content.
  func setPlaceholder(_ text: String?) {
    guard let text = text, !text.isEmpty else {
      editor.placeholderText = nil
      refreshEditorAccessibility()
      return
    }
    editor.placeholderText = NSAttributedString(
      string: text,
      attributes: [
        .font: UnfoldFonts.body(),
        .foregroundColor: UnfoldColors.textMuted,
      ])
    refreshEditorAccessibility()
  }

  /// Toggles whether the editor accepts edits. Mirrors `editor.isEditable`.
  func setEditable(_ editable: Bool) {
    editor.isEditable = editable
    refreshEditorAccessibility()
    // Proton's AutogrowingTextView starts with isScrollEnabled=false and
    // manages it dynamically during layout. When entering read mode, the
    // content likely exceeds the view bounds — force scrolling on so the
    // user can scroll through the note. AutogrowingTextView will re-manage
    // this when layout changes occur (e.g. keyboard appears in edit mode).
    if !editable {
      editor.isScrollEnabled = true
    }
  }

  /// Sets the keyboard appearance. Accepts `"default"`, `"light"`, or
  /// `"dark"`; anything else maps to `.default`.
  /// UIKit does not live-update an already-showing keyboard when
  /// `keyboardAppearance` changes — `reloadInputViews()` forces a refresh so
  /// the keyboard chrome matches the current app theme immediately.
  func setKeyboardAppearance(_ appearance: String) {
    let nextAppearance: UIKeyboardAppearance
    switch appearance {
    case "light": nextAppearance = .light
    case "dark": nextAppearance = .dark
    default: nextAppearance = .default
    }
    currentKeyboardAppearance = nextAppearance
    editor.keyboardAppearance = appearance == "light" ? .light : appearance == "dark" ? .dark : .default
    if editor.isFirstResponder {
      editor.reloadInputViews()
    }
  }

  func setKeyboardToolbarHeight(_ height: Double) {
    let nextHeight = max(0, CGFloat(height))
    guard abs(nextHeight - keyboardToolbarHeight) >= 0.5 else { return }
    keyboardToolbarHeight = nextHeight
    updateEditorScrollInsets()
    scheduleCaretVisibilityUpdate()
  }

  func setBottomOverlayInset(_ inset: Double) {
    let nextInset = max(0, CGFloat(inset))
    guard abs(nextInset - bottomOverlayInset) >= 0.5 else { return }
    bottomOverlayInset = nextInset
    updateEditorScrollInsets()
    scheduleCaretVisibilityUpdate()
  }

  private func updateEditorScrollInsets() {
    let toolbarInset = keyboardToolbarHeight > 0 ? keyboardToolbarHeight + 16 : 0
    let bottomInset = max(toolbarInset, bottomOverlayInset)
    editor.contentInset = UIEdgeInsets(top: 0, left: 0, bottom: bottomInset, right: 0)
    editor.verticalScrollIndicatorInsets = UIEdgeInsets(top: 0, left: 0, bottom: bottomInset, right: 0)
  }

  /// Requests focus 300ms after mount so the host view has finished layout and

  /// from the prop setter on first mount — the delay lets layout settle so
  /// the keyboard doesn't animate in before the view is positioned.
  func requestAutoFocus() {
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { [weak self] in
      _ = self?.editor.becomeFirstResponder()
    }
  }

  // MARK: - Public commands — block types

  /// Applies a block type to the current paragraph. Accepted values:
  /// `"p"`, `"h1"`, `"h2"`, `"h3"`, `"blockquote"`, `"pre"`. Unknown values
  /// are silently ignored so JS callers can't crash the bridge by typoing.
  func setBlockType(_ type: String) {
    let paraRange = currentParagraphRange()

    // For empty content (length 0), skip attribute manipulation — just set
    // typingAttributes so the next typed character inherits the block style.
    if paraRange.length == 0 {
      let attrs = blockTypeAttributes(type)
      if attrs.isEmpty { return }
      DispatchQueue.main.async { [weak self] in
        self?.editor.typingAttributes = attrs
        self?.refreshSelectionState()
      }
      scheduleHtmlEmit()
      return
    }

    // Bold and italic are part of the font, so plain words and quotes keep
    // theirs, and only the font of a heading or code goes.
    if type == "p" || type == "blockquote" { restoreBodyFont(in: paraRange) }

    // A heading or a quote is not a list item.
    if type != "p" {
      clearCheckedLine(in: paraRange)
      editor.removeAttribute(.listItem, at: paraRange)
    }

    // Always clear previous block-type marker so switching between
    // blockquote / code / plain doesn't leave stale markers.
    editor.removeAttribute(.unfoldBlockType, at: paraRange)
    if type != "pre" {
      editor.removeAttribute(.backgroundColor, at: paraRange)
    }

    switch type {
    case "p", "blockquote":
      var attrs = blockTypeAttributes(type)
      attrs[.font] = nil
      editor.addAttributes(attrs, at: paraRange)

    case "h1", "h2", "h3":
      let (font, spacingBefore): (UIFont, CGFloat) = {
        switch type {
        case "h1": return (UnfoldFonts.h1, 16)
        case "h2": return (UnfoldFonts.h2, 12)
        default:   return (UnfoldFonts.h3, 10)
        }
      }()
      let paragraph = NSMutableParagraphStyle()
      // Keep headings visually distinct, but keep the handoff into body copy
      // tight enough that the first paragraph doesn't feel detached.
      paragraph.paragraphSpacing = 2
      paragraph.paragraphSpacingBefore = spacingBefore
      paragraph.lineHeightMultiple = 1.15
      editor.addAttributes([
        .font: font,
        .foregroundColor: UnfoldColors.text,
        .paragraphStyle: paragraph,
        .unfoldBlockType: type,
      ], at: paraRange)

    case "pre":
      let mono = UIFont.monospacedSystemFont(ofSize: 15, weight: .regular)
      let paragraph = NSMutableParagraphStyle()
      paragraph.paragraphSpacing = 6
      paragraph.paragraphSpacingBefore = 6
      editor.addAttributes([
        .font: mono,
        .foregroundColor: UnfoldColors.text,
        .backgroundColor: UnfoldColors.inputBackground,
        .paragraphStyle: paragraph,
        .unfoldBlockType: "codeBlock",
      ], at: paraRange)

    default:
      return
    }

    // Sync typing attributes so new characters typed on a freshly-formatted
    // empty line inherit the block style (font, color, paragraph, marker).
    // Deferred to next run-loop tick because Proton resets typingAttributes
    // synchronously during attribute changes.
    DispatchQueue.main.async { [weak self] in
      guard let self = self else { return }
      let loc = self.editor.selectedRange.location
      if loc < self.editor.attributedText.length {
        var attrs = self.editor.attributedText.attributes(at: loc, effectiveRange: nil)
        attrs.removeValue(forKey: .attachment)
        self.editor.typingAttributes = attrs
      } else if self.editor.attributedText.length > 0 {
        let last = self.editor.attributedText.length - 1
        var attrs = self.editor.attributedText.attributes(at: last, effectiveRange: nil)
        attrs.removeValue(forKey: .attachment)
        self.editor.typingAttributes = attrs
      }
      self.refreshSelectionState()
    }

    // The bar beside a quote comes and goes with it.
    lineDecorationOverlay.invalidate()
    scheduleHtmlEmit()
  }

  // MARK: - Public commands — lists

  /// Toggles list formatting on the current line / selection. Accepted
  /// values: `"bullet"`, `"ordered"`, `"checklist"`.
  func setList(_ type: String) {
    let value: Any
    switch type {
    case "bullet":    value = "bullet"
    case "ordered":   value = "ordered"
    case "checklist": value = ChecklistItem(checked: false)
    default: return
    }

    let lineRange = currentLineRange()
    if lineRange.length > 0,
       let existingValue = firstAttribute(.listItem, in: editor.attributedText, range: lineRange) {
      clearCheckedLine(in: lineRange)
      if sameListKind(existingValue, value) {
        ListCommand().execute(on: editor, attributeValue: nil)
      } else {
        editor.addAttribute(.listItem, value: value, at: lineRange)
        editor.typingAttributes[.listItem] = value
      }
      normalizeCurrentLineMetricsAfterListChange()
      scheduleHtmlEmit()
      refreshSelectionState()
      return
    }

    // Pre-seed typingAttributes with a full body style when the current
    // paragraph is empty. Proton's `createListItemInANewLine` inserts a
    // blank-line filler (ZWSP) that inherits whatever typingAttributes are
    // present at the moment. Without a body font / paragraphStyle set,
    // the first bullet ends up using the default system font metrics and
    // the marker rect (drawn at paragraphSpacingBefore from the line top)
    // sits low relative to the text baseline — while subsequent bullets,
    // created via Enter from an already-styled line, inherit consistent
    // metrics and render correctly.
    let paraRange = currentParagraphRange()
    if paraRange.length == 0 {
      var attrs = editor.typingAttributes
      attrs[.font] = UnfoldFonts.body()
      attrs[.foregroundColor] = UnfoldColors.text
      let p = NSMutableParagraphStyle()
      p.paragraphSpacing = 4
      attrs[.paragraphStyle] = p
      attrs[.unfoldBlockType] = nil
      editor.typingAttributes = attrs
    } else if detectedBlockType(in: editor.attributedText, range: paraRange) == "blockquote" {
      // The indent of a quote would count as a level of the list.
      var attrs = blockTypeAttributes("p")
      attrs[.font] = nil
      editor.removeAttribute(.unfoldBlockType, at: paraRange)
      editor.addAttributes(attrs, at: paraRange)
      lineDecorationOverlay.invalidate()
    }

    ListCommand().execute(on: editor, attributeValue: value)
    normalizeCurrentLineMetricsAfterListChange()
    scheduleHtmlEmit()
    refreshSelectionState()
  }

  /// Clears list formatting on the current line / selection. Uses
  /// `ListCommand`'s nil-value branch which resets paragraph style and
  /// removes `.listItem`.
  func clearList() {
    if normalizeIndentedParagraphWithoutListIfNeeded() {
      scheduleHtmlEmit()
      refreshSelectionState()
      return
    }

    clearCheckedLine(in: currentLineRange())
    ListCommand().execute(on: editor, attributeValue: nil)
    normalizeCurrentLineMetricsAfterListChange()
    scheduleHtmlEmit()
    refreshSelectionState()
  }

  /// Toggles the checked state of the checklist item on the current line.
  /// No-op if the current line isn't a checklist item.
  func toggleChecklist() {
    let lineRange = currentLineRange()
    guard lineRange.length > 0 else { return }
    toggleChecklist(at: lineRange.location)
  }

  /// Whether every selected line is a list item. Proton turns other lines in
  /// the selection into empty items, which loses their words.
  private func selectionIsList() -> Bool {
    let lines = currentLineRange()
    guard lines.length > 0 else { return editor.typingAttributes[.listItem] != nil }
    let text = editor.attributedText
    var isList = true
    text.enumerateAttribute(.listItem, in: lines, options: []) { value, run, stop in
      // The break after an item doesn't always carry the item.
      let isOnlyBreaks = text.attributedSubstring(from: run).string.allSatisfy(\.isNewline)
      if value == nil, !isOnlyBreaks {
        isList = false
        stop.pointee = true
      }
    }
    return isList
  }

  func indentList() {
    guard selectionIsList() else { return }
    ListIndentCommand().execute(on: editor)
    normalizeCurrentLineMetricsAfterListChange()
    scheduleHtmlEmit()
    refreshSelectionState()
  }

  func outdentList() {
    if normalizeIndentedParagraphWithoutListIfNeeded() {
      scheduleHtmlEmit()
      refreshSelectionState()
      return
    }
    guard selectionIsList() else { return }

    if editor.selectedRange.length == 0 {
      let lineRange = currentLineRange()
      if lineRange.length > 0 {
        editor.selectedRange = lineRange
        ListOutdentCommand().execute(on: editor)
        editor.selectedRange = NSRange(location: lineRange.location, length: 0)
        normalizeCurrentLineMetricsAfterListChange()
        scheduleHtmlEmit()
        refreshSelectionState()
        return
      }
    }

    ListOutdentCommand().execute(on: editor)
    normalizeCurrentLineMetricsAfterListChange()
    scheduleHtmlEmit()
    refreshSelectionState()
  }

  // MARK: - Public commands — history

  func undo() {
    editor.undoManager?.undo()
    scheduleHtmlEmit()
    refreshSelectionState()
  }

  func redo() {
    editor.undoManager?.redo()
    scheduleHtmlEmit()
    refreshSelectionState()
  }

  // MARK: - Public commands — insertion

  /// Inserts an image at the current cursor position from a local file URI
  /// (`file://...` or a bare path). Scales to 320pt max width preserving
  /// aspect ratio. Silently no-ops if the image can't be decoded.
  func insertImage(_ uri: String) {
    guard let image = loadImage(from: uri) else { return }
    let maxWidth: CGFloat = 320
    let scale = min(1.0, maxWidth / max(image.size.width, 1))
    let displaySize = CGSize(
      width: image.size.width * scale,
      height: image.size.height * scale)

    let attachment = UnfoldImageAttachment(
      image: image,
      sourceURI: uri,
      bounds: CGRect(origin: .zero, size: displaySize))

    let attachmentString = NSMutableAttributedString()
    attachmentString.append(NSAttributedString(string: "\n"))
    attachmentString.append(NSAttributedString(attachment: attachment))
    attachmentString.append(NSAttributedString(string: "\n", attributes: [
      .font: UnfoldFonts.body(),
      .foregroundColor: UnfoldColors.text,
    ]))

    editor.replaceCharacters(in: editor.selectedRange, with: attachmentString)
    scheduleHtmlEmit()
  }

  // MARK: - EditorViewDelegate

  func editor(_ editor: EditorView, didChangeTextAt range: NSRange) {
    normalizeTrailingNewlineAfterHeadingIfNeeded()
    lineDecorationOverlay.invalidate()
    needsCaretVisibilityAfterLayout = true
    // WR-22: the scripture rescan and accessibility refresh both copy and
    // walk the FULL document (attributedText.string + regex). Doing that on
    // every keystroke on the main thread costs O(note length) per character.
    // Both now ride the 200ms debounced html-emit (and its flush paths), so a
    // typing burst pays for one pass instead of one per keystroke.
    scheduleHtmlEmit()
    refreshSelectionState()
  }

  func editor(_ editor: EditorView, didLayout content: NSAttributedString) {
    layoutOverlay()
    guard needsCaretVisibilityAfterLayout else { return }
    needsCaretVisibilityAfterLayout = false
    scheduleCaretVisibilityUpdate()
  }

  func editor(_ editor: EditorView, didReceiveFocusAt range: NSRange) {
    onFocus?()
  }

  func editor(_ editor: EditorView, didLoseFocusFrom range: NSRange) {
    // Land a pending debounced scan/emit before editing ends so chips and
    // the JS-side scripture refs are current at save time (WR-22). Gated so
    // a focus/blur cycle with no edits doesn't emit unchanged HTML into the
    // autosave path.
    if changeDebounceTimer != nil {
      flushPendingHtml()
    }
    onBlur?()
  }

  /// Resets typingAttributes to body when Enter is pressed. Without this,
  /// pressing Enter in an H1/H2/H3 keeps the heading font + paragraph style
  /// on the new line; pressing Enter in body that followed a heading leaves
  /// the heading's `paragraphSpacingBefore` on the new empty paragraph
  /// (visible as an outsized gap). Skips list + code-block paragraphs, and the
  /// inside of a quote, since those have their own continuation/style rules.
  func editor(
    _ editor: EditorView,
    shouldHandle key: EditorKey,
    modifierFlags: UIKeyModifierFlags,
    at range: NSRange,
    handled: inout Bool
  ) {
    guard key == .enter else { return }

    let text = editor.attributedText
    let nsString = text.string as NSString
    let paraRange = nsString.paragraphRange(for: range)

    // An empty quote at the end of the note has no character to carry it, only
    // the typing attributes. Enter there ends it without another line.
    if paraRange.length == 0, editor.typingAttributes[.unfoldBlockType] as? String == "blockquote" {
      handled = true
      DispatchQueue.main.async { [weak self] in
        guard let self = self else { return }
        self.editor.typingAttributes = self.blockTypeAttributes("p")
        self.refreshSelectionState()
      }
      return
    }
    guard paraRange.length > 0 else { return }

    // Skip list paragraphs — Proton's ListTextProcessor owns their
    // continuation + exit logic, and overwriting typingAttributes here
    // would strip the .listItem attr off the next character.
    if firstAttribute(.listItem, in: text, range: paraRange) != nil {
      return
    }

    let blockType = detectedBlockType(in: text, range: paraRange)

    // Skip code blocks — mono font + distinct paragraph spacing we want to keep.
    if blockType == "codeBlock" {
      return
    }

    let isHeading = blockType == "h1" || blockType == "h2" || blockType == "h3"

    // Enter after the last word of a quote leaves it, as after a heading.
    let endsWithBreak = nsString.substring(with: paraRange).hasSuffix("\n")
    let lastPosition = NSMaxRange(paraRange) - (endsWithBreak ? 1 : 0)
    let leavesQuote = blockType == "blockquote" && range.length == 0 && range.location >= lastPosition

    if isHeading || leavesQuote {
      handled = true

      let insertionLocation = range.location + range.length
      let bodyAttrs = blockTypeAttributes("p")
      let newline = NSAttributedString(string: "\n", attributes: bodyAttrs)

      self.editor.replaceCharacters(in: range, with: newline)

      let bodyParagraphStart = insertionLocation + 1
      let newString = self.editor.attributedText.string as NSString
      let bodyParagraphRange: NSRange
      if bodyParagraphStart < self.editor.attributedText.length {
        bodyParagraphRange = newString.paragraphRange(
          for: NSRange(location: bodyParagraphStart, length: 0))
      } else {
        bodyParagraphRange = NSRange(location: insertionLocation, length: 1)
      }

      if bodyParagraphRange.length > 0 {
        self.editor.removeAttribute(.unfoldBlockType, at: bodyParagraphRange)
        self.editor.addAttributes(bodyAttrs, at: bodyParagraphRange)
      }

      self.editor.selectedRange = NSRange(location: bodyParagraphStart, length: 0)
      // Moving the caret takes the attributes of the character before it, which
      // at the end of a note is still the quote's.
      self.editor.typingAttributes = bodyAttrs
      self.lineDecorationOverlay.invalidate()
      self.refreshSelectionState()
      self.scheduleHtmlEmit()
      return
    }

    // Inside a quote, Enter makes two paragraphs of the same quote.
    if blockType == "blockquote" { return }

    let bodyPStyle = NSMutableParagraphStyle()
    bodyPStyle.paragraphSpacing = 4
    bodyPStyle.paragraphSpacingBefore = 0
    bodyPStyle.lineHeightMultiple = 0
    bodyPStyle.firstLineHeadIndent = 0
    bodyPStyle.headIndent = 0

    // Defer to next runloop so our reset runs AFTER Proton inserts the \n
    // and UITextView recomputes typingAttributes from attrs-at-cursor. If we
    // set it synchronously here, Proton's downstream processing overrides it.
    DispatchQueue.main.async { [weak self] in
      guard let self = self else { return }
      var attrs = self.editor.typingAttributes
      // Always reset paragraphStyle so heading paragraphSpacingBefore can't
      // bleed into the new paragraph and produce an oversized gap.
      attrs[.paragraphStyle] = bodyPStyle
      // Strip any stale block-type marker so the new paragraph is plain body.
      attrs[.unfoldBlockType] = nil
      if isHeading {
        attrs[.font] = UnfoldFonts.body()
        attrs[.foregroundColor] = UnfoldColors.text
      }
      self.editor.typingAttributes = attrs

      // typingAttributes only controls attrs for FUTURE characters. The \n
      // that was just inserted above still carries the heading's
      // paragraphStyle — and because paragraph styles apply to the whole
      // paragraph (the new empty paragraph IS just that \n), the empty line
      // below the heading renders with H1's paragraphSpacingBefore + line
      // height until the user types at least one character. Retroactively
      // patch the just-inserted \n so the empty paragraph renders with body
      // metrics immediately.
      let cursor = self.editor.selectedRange.location
      let textLength = self.editor.attributedText.length
      if cursor > 0 && cursor <= textLength {
        let newlineRange = NSRange(location: cursor - 1, length: 1)
        var nlAttrs: [NSAttributedString.Key: Any] = [.paragraphStyle: bodyPStyle]
        if isHeading {
          nlAttrs[.font] = UnfoldFonts.body()
          nlAttrs[.foregroundColor] = UnfoldColors.text
        }
        self.editor.addAttributes(nlAttrs, at: newlineRange)
      }
      self.refreshSelectionState()
    }
  }

  func editor(
    _ editor: EditorView,
    didChangeSelectionAt range: NSRange,
    attributes: [NSAttributedString.Key: Any],
    contentType: EditorContent.Name
  ) {
    normalizeSelectionAfterHeadingBreakIfNeeded(range)

    // Re-apply keyboard appearance — UIKit can reset it when the cursor
    // moves between paragraphs with different font attributes (e.g.
    // heading → body), causing light/dark keyboard mismatch.
    if editor.keyboardAppearance != currentKeyboardAppearance {
      editor.keyboardAppearance = currentKeyboardAppearance
      if editor.isFirstResponder {
        editor.reloadInputViews()
      }
    }

    let state = HtmlEncoder.querySelectionState(
      in: editor.attributedText,
      selectedRange: range,
      typingAttributes: editor.typingAttributes)
    throttleSelectionEmit(state)

    // Keep caret visible above the keyboard on cursor moves too (arrow keys,
    // tapping into a paragraph below the fold, etc.) — not just on typing.
    // But if a text edit already requested a post-layout correction, let that
    // later pass own the scroll so we don't auto-scroll once on stale line
    // geometry and then correct again after layout settles.
    if !needsCaretVisibilityAfterLayout {
      scheduleCaretVisibilityUpdate()
    }
  }

  private func scheduleCaretVisibilityUpdate() {
    guard !hasPendingCaretVisibilityUpdate else { return }
    hasPendingCaretVisibilityUpdate = true
    DispatchQueue.main.async { [weak self] in
      guard let self = self else { return }
      self.hasPendingCaretVisibilityUpdate = false
      self.ensureCaretVisible()
    }
  }

  /// Keeps the caret comfortably above the keyboard as the user types or
  /// moves the cursor. Proton's EditorView is itself a UIScrollView + custom
  /// content; `scrollRectToVisible` only scrolls the MINIMUM amount needed,
  /// which parks the caret right at the bottom of visible bounds (the
  /// keyboard's top edge) so the line the user is typing on is still clipped.
  /// Instead, compute the caret's Y in content coords and force a scroll
  /// offset that keeps ≥`bottomSafeZone` points of breathing room below.
  private func ensureCaretVisible() {
    guard editor.isFirstResponder else { return }
    guard let selectedRange = editor.textInput.selectedTextRange else { return }
    guard let targetRect = currentSelectedLineRect(fallbackTo: selectedRange.end),
          !targetRect.isNull,
          !targetRect.isInfinite else { return }

    let scrollView = editor.scrollView
    let adjustedInsets = scrollView.adjustedContentInset
    let visibleTop = scrollView.contentOffset.y + adjustedInsets.top
    let visibleHeight = scrollView.bounds.height - adjustedInsets.top - adjustedInsets.bottom
    guard visibleHeight > 0 else { return }
    let visibleBottom = visibleTop + visibleHeight

    // Reserve enough breathing room below the active line so descenders,
    // list markers, and the React Native toolbar sitting above the keyboard all
    // stay visible without tugging the scroll position on every keystroke.
    let bottomSafeZone: CGFloat = 24
    let topSafeZone: CGFloat = 16

    let caretTop = targetRect.minY
    let caretBottom = targetRect.maxY

    var targetOffsetY = scrollView.contentOffset.y
    if caretBottom > visibleBottom - bottomSafeZone {
      targetOffsetY = caretBottom - scrollView.bounds.height + adjustedInsets.bottom + bottomSafeZone
    } else if caretTop < visibleTop + topSafeZone {
      targetOffsetY = caretTop - adjustedInsets.top - topSafeZone
    } else {
      return
    }

    let minOffsetY = -adjustedInsets.top
    let maxOffsetY = max(minOffsetY, scrollView.contentSize.height - scrollView.bounds.height + adjustedInsets.bottom)
    targetOffsetY = min(max(minOffsetY, targetOffsetY), maxOffsetY)
    if abs(targetOffsetY - scrollView.contentOffset.y) < 1.5 { return }
    scrollView.setContentOffset(CGPoint(x: 0, y: targetOffsetY), animated: false)
  }

  private func currentSelectedLineRect(fallbackTo position: UITextPosition) -> CGRect? {
    let textInput = editor.textInput
    guard let textView = textInput as? UITextView else {
      let caretRect = textInput.caretRect(for: position)
      return (!caretRect.isNull && !caretRect.isInfinite) ? caretRect.insetBy(dx: 0, dy: -6) : nil
    }

    let text = textView.attributedText.string as NSString
    if text.length == 0 {
      let caretRect = textInput.caretRect(for: position)
      return (!caretRect.isNull && !caretRect.isInfinite) ? caretRect.insetBy(dx: 0, dy: -6) : nil
    }

    let probeLocation = min(max(editor.selectedRange.location, 0), max(text.length - 1, 0))
    let lineRange = text.lineRange(for: NSRange(location: probeLocation, length: 0))
    if lineRange.location != NSNotFound,
       textView.layoutManager.numberOfGlyphs > 0 {
      let glyphRange = textView.layoutManager.glyphRange(forCharacterRange: lineRange, actualCharacterRange: nil)
      if glyphRange.location != NSNotFound,
         textView.layoutManager.isValidGlyphIndex(glyphRange.location) {
        var effectiveRange = NSRange()
        var lineRect = textView.layoutManager.lineFragmentUsedRect(forGlyphAt: glyphRange.location, effectiveRange: &effectiveRange)
        if !lineRect.isNull && effectiveRange.location != NSNotFound {
          lineRect.origin.x += textView.textContainerInset.left
          lineRect.origin.y += textView.textContainerInset.top

          if lineRange.endLocation >= text.length,
             textView.layoutManager.extraLineFragmentRect.height > 0 {
            var extraRect = textView.layoutManager.extraLineFragmentRect
            extraRect.origin.x += textView.textContainerInset.left
            extraRect.origin.y += textView.textContainerInset.top
            lineRect = lineRect.union(extraRect)
          }

          return lineRect.insetBy(dx: 0, dy: -6)
        }
      }
    }

    guard lineRange.length > 0,
          let start = textInput.position(from: textInput.beginningOfDocument, offset: lineRange.location),
          let end = textInput.position(from: textInput.beginningOfDocument, offset: NSMaxRange(lineRange)),
          let textRange = textInput.textRange(from: start, to: end) else {
      let caretRect = textInput.caretRect(for: position)
      return (!caretRect.isNull && !caretRect.isInfinite) ? caretRect.insetBy(dx: 0, dy: -6) : nil
    }

    var unionRect: CGRect = .null
    for selectionRect in textInput.selectionRects(for: textRange) {
      let rect = selectionRect.rect
      guard rect.height > 1, rect.width > 0 else { continue }
      unionRect = unionRect.union(rect)
    }

    let caretRect = textInput.caretRect(for: position)
    if !caretRect.isNull && !caretRect.isInfinite {
      unionRect = unionRect.isNull ? caretRect : unionRect.union(caretRect)
    }

    guard !unionRect.isNull else { return nil }
    return unionRect.insetBy(dx: 0, dy: -6)
  }

  // MARK: - Internals

  /// Returns the set of attributes for a given block type, suitable for
  /// setting as typingAttributes on an empty paragraph.
  private func blockTypeAttributes(_ type: String) -> [NSAttributedString.Key: Any] {
    switch type {
    case "p":
      let p = NSMutableParagraphStyle()
      p.paragraphSpacing = 4
      p.paragraphSpacingBefore = 0
      p.lineHeightMultiple = 0
      return [.font: UnfoldFonts.body(), .foregroundColor: UnfoldColors.text, .paragraphStyle: p]
    case "blockquote":
      // As HtmlDecoder draws one.
      let p = NSMutableParagraphStyle()
      p.firstLineHeadIndent = 16
      p.headIndent = 16
      p.paragraphSpacing = 8
      p.paragraphSpacingBefore = 8
      return [.font: UnfoldFonts.body(), .foregroundColor: UnfoldColors.textMuted, .paragraphStyle: p, .unfoldBlockType: "blockquote"]
    case "h1":
      let p = NSMutableParagraphStyle(); p.paragraphSpacing = 2; p.paragraphSpacingBefore = 16; p.lineHeightMultiple = 1.15
      return [.font: UnfoldFonts.h1, .foregroundColor: UnfoldColors.text, .paragraphStyle: p, .unfoldBlockType: "h1"]
    case "h2":
      let p = NSMutableParagraphStyle(); p.paragraphSpacing = 2; p.paragraphSpacingBefore = 12; p.lineHeightMultiple = 1.15
      return [.font: UnfoldFonts.h2, .foregroundColor: UnfoldColors.text, .paragraphStyle: p, .unfoldBlockType: "h2"]
    case "h3":
      let p = NSMutableParagraphStyle(); p.paragraphSpacing = 2; p.paragraphSpacingBefore = 10; p.lineHeightMultiple = 1.15
      return [.font: UnfoldFonts.h3, .foregroundColor: UnfoldColors.text, .paragraphStyle: p, .unfoldBlockType: "h3"]
    case "pre":
      let p = NSMutableParagraphStyle(); p.paragraphSpacing = 6; p.paragraphSpacingBefore = 6
      return [.font: UIFont.monospacedSystemFont(ofSize: 15, weight: .regular), .foregroundColor: UnfoldColors.text, .paragraphStyle: p, .unfoldBlockType: "codeBlock"]
    default:
      return [:]
    }
  }

  /// Returns the first non-nil attribute value inside `range`, scanning left to
  /// right. Block identity can disappear at `range.location` after user edits,
  /// so Enter-handling and list/code detection must inspect the whole paragraph.
  private func firstAttribute(
    _ key: NSAttributedString.Key,
    in str: NSAttributedString,
    range: NSRange
  ) -> Any? {
    var result: Any? = nil
    str.enumerateAttribute(key, in: range, options: []) { value, _, stop in
      if let value = value {
        result = value
        stop.pointee = true
      }
    }
    return result
  }

  private func detectedBlockType(in str: NSAttributedString, range: NSRange) -> String? {
    if let explicit = firstAttribute(.unfoldBlockType, in: str, range: range) as? String {
      return explicit
    }

    if firstAttribute(.listItem, in: str, range: range) != nil {
      return "list"
    }

    if let font = firstAttribute(.font, in: str, range: range) as? UIFont {
      let isBoldish = font.fontDescriptor.symbolicTraits.contains(.traitBold)
        || font.fontName.lowercased().contains("semibold")
        || font.fontName.lowercased().contains("bold")

      if isBoldish, UnfoldFonts.isLargerThanBody(font) {
        if font.pointSize >= 26 { return "h1" }
        if font.pointSize >= 20 { return "h2" }
        if font.pointSize >= 17 { return "h3" }
      }
    }

    return nil
  }

  private static func escapeHTML(_ s: String) -> String {
    s.replacingOccurrences(of: "&", with: "&amp;")
      .replacingOccurrences(of: "<", with: "&lt;")
      .replacingOccurrences(of: ">", with: "&gt;")
      .replacingOccurrences(of: "\"", with: "&quot;")
  }

  private func sameListKind(_ lhs: Any, _ rhs: Any) -> Bool {
    switch (lhs, rhs) {
    case (_ as ChecklistItem, _ as ChecklistItem):
      return true
    case let (lhs as String, rhs as String):
      return lhs == rhs
    default:
      return false
    }
  }

  /// Re-samples the current line after list commands so caret geometry and
  /// typingAttributes don't keep stale heading-era metrics. Proton's list
  /// indent/outdent flow updates `.paragraphStyle` / `.listItem`, but it can
  /// leave the current insertion line carrying old block-style font or
  /// line-height metadata, which then makes the caret/selection handles look
  /// oversized even though visible list text is body-sized.
  private func normalizeCurrentLineMetricsAfterListChange() {
    DispatchQueue.main.async { [weak self] in
      guard let self = self else { return }

      let lineRange = self.currentLineRange()
      guard lineRange.length > 0 else { return }

      let blankLineFiller = "\u{200B}"
      let lineText = self.editor.attributedText.substring(from: lineRange)
      let isEmptyListLine = lineText.isEmpty
        || lineText == "\n"
        || lineText == blankLineFiller
        || lineText == "\(blankLineFiller)\n"

      let existingParagraphStyle = self.firstAttribute(
        .paragraphStyle,
        in: self.editor.attributedText,
        range: lineRange
      ) as? NSParagraphStyle
      let listValue = self.firstAttribute(
        .listItem,
        in: self.editor.attributedText,
        range: lineRange
      )

      var normalizedParagraph = (existingParagraphStyle?.mutableCopy() as? NSMutableParagraphStyle)
        ?? NSMutableParagraphStyle()
      normalizedParagraph.lineHeightMultiple = 0
      normalizedParagraph.paragraphSpacingBefore = listValue != nil
        ? self.formattingProvider.listLineFormatting.spacingBefore
        : 0
      if listValue == nil {
        normalizedParagraph.firstLineHeadIndent = 0
        normalizedParagraph.headIndent = 0
        normalizedParagraph.paragraphSpacing = 4
      }

      var normalizedAttrs = self.editor.typingAttributes
      normalizedAttrs[.font] = UnfoldFonts.body()
      normalizedAttrs[.foregroundColor] = UnfoldColors.text
      normalizedAttrs[.paragraphStyle] = normalizedParagraph
      normalizedAttrs[.unfoldBlockType] = nil
      if let listValue {
        normalizedAttrs[.listItem] = listValue
      } else {
        normalizedAttrs[.listItem] = nil
      }
      self.editor.typingAttributes = normalizedAttrs

      if isEmptyListLine {
        // The filler has the font of the line above, and the first word typed
        // would take it.
        self.editor.addAttribute(.font, value: UnfoldFonts.body(), at: lineRange)
      } else {
        self.restoreBodyFont(in: lineRange)
      }
      if listValue == nil { self.clearCheckedLine(in: lineRange) }
      self.editor.removeAttribute(.unfoldBlockType, at: lineRange)
      self.editor.addAttribute(.foregroundColor, value: UnfoldColors.text, at: lineRange)
      self.editor.addAttribute(.paragraphStyle, value: normalizedParagraph, at: lineRange)
      if let listValue {
        self.editor.addAttribute(.listItem, value: listValue, at: lineRange)
      } else {
        self.editor.removeAttribute(.listItem, at: lineRange)
      }
    }
  }

  /// Takes away the font of a heading or code. Other words only come back to
  /// the size of the body, since bold and italic are part of the font.
  private func restoreBodyFont(in range: NSRange) {
    let body = UnfoldFonts.body()
    var changes: [(font: UIFont, range: NSRange)] = []
    editor.attributedText.enumerateAttributes(in: range, options: []) { attrs, run, _ in
      let marker = attrs[.unfoldBlockType] as? String
      guard let font = attrs[.font] as? UIFont, marker == nil || marker == "blockquote" else {
        changes.append((body, run))
        return
      }
      guard UnfoldFonts.isLargerThanBody(font) else { return }
      var restored = body
      if font.contains(trait: .traitBold) { restored = restored.adding(trait: .traitBold) }
      if font.contains(trait: .traitItalic) { restored = restored.adding(trait: .traitItalic) }
      changes.append((restored, run))
    }
    for change in changes { editor.addAttribute(.font, value: change.font, at: change.range) }
  }

  /// A checked item is drawn with a line through it in a color of its own.
  /// The writer never chose that line, so it goes when the words stop being
  /// that item.
  private func clearCheckedLine(in range: NSRange) {
    guard range.length > 0 else { return }
    var ranges: [NSRange] = []
    editor.attributedText.enumerateAttribute(.strikethroughColor, in: range, options: []) { value, run, _ in
      if value != nil { ranges.append(run) }
    }
    guard !ranges.isEmpty else { return }
    for run in ranges { editor.removeAttributes([.strikethroughStyle, .strikethroughColor], at: run) }
    var typing = editor.typingAttributes
    typing.removeValue(forKey: .strikethroughStyle)
    typing.removeValue(forKey: .strikethroughColor)
    editor.typingAttributes = typing
  }

  @discardableResult
  private func normalizeIndentedParagraphWithoutListIfNeeded() -> Bool {
    let lineRange = currentLineRange()
    guard lineRange.length > 0 else { return false }
    guard firstAttribute(.listItem, in: editor.attributedText, range: lineRange) == nil else { return false }
    // Quotes and code are indented on purpose.
    guard firstAttribute(.unfoldBlockType, in: editor.attributedText, range: lineRange) == nil else { return false }

    let attrs = editor.attributedText.attributes(at: lineRange.location, effectiveRange: nil)
    guard let paragraphStyle = attrs[.paragraphStyle] as? NSParagraphStyle,
          paragraphStyle.firstLineHeadIndent > 0 || paragraphStyle.headIndent > 0 else {
      return false
    }

    let bodyAttrs = blockTypeAttributes("p")
    var lineAttrs = bodyAttrs
    lineAttrs[.font] = nil
    restoreBodyFont(in: lineRange)
    editor.addAttributes(lineAttrs, at: lineRange)
    editor.removeAttribute(.listItem, at: lineRange)

    var typing = editor.typingAttributes
    typing[.listItem] = nil
    typing[.paragraphStyle] = bodyAttrs[.paragraphStyle]
    typing[.font] = bodyAttrs[.font]
    typing[.foregroundColor] = bodyAttrs[.foregroundColor]
    editor.typingAttributes = typing
    return true
  }

  private func normalizeTrailingNewlineAfterHeadingIfNeeded() {
    let cursor = editor.selectedRange.location
    let text = editor.attributedText
    let nsString = text.string as NSString

    guard cursor > 0, cursor <= text.length else { return }
    let newlineRange = NSRange(location: cursor - 1, length: 1)
    guard nsString.substring(with: newlineRange) == "\n" else { return }

    let previousProbeLocation = max(0, cursor - 2)
    let previousParagraphRange = nsString.paragraphRange(
      for: NSRange(location: previousProbeLocation, length: 0))

    let previousBlockType = detectedBlockType(in: text, range: previousParagraphRange)
    let wasHeading = previousBlockType == "h1" || previousBlockType == "h2" || previousBlockType == "h3"
    guard wasHeading else { return }

    let bodyAttrs = blockTypeAttributes("p")
    editor.removeAttribute(.unfoldBlockType, at: newlineRange)
    editor.addAttributes(bodyAttrs, at: newlineRange)
    editor.typingAttributes = bodyAttrs
    refreshSelectionState()
  }

  private func normalizeSelectionAfterHeadingBreakIfNeeded(_ range: NSRange) {
    guard range.length == 0 else { return }

    let text = editor.attributedText
    let nsString = text.string as NSString
    let cursor = range.location

    guard cursor > 0, cursor <= text.length else { return }
    let newlineRange = NSRange(location: cursor - 1, length: 1)
    guard nsString.substring(with: newlineRange) == "\n" else { return }

    let previousProbeLocation = max(0, cursor - 2)
    let previousParagraphRange = nsString.paragraphRange(
      for: NSRange(location: previousProbeLocation, length: 0))
    let previousBlockType = detectedBlockType(in: text, range: previousParagraphRange)
    let wasHeading = previousBlockType == "h1" || previousBlockType == "h2" || previousBlockType == "h3"
    guard wasHeading else { return }

    let bodyAttrs = blockTypeAttributes("p")
    editor.removeAttribute(.unfoldBlockType, at: newlineRange)
    editor.addAttributes(bodyAttrs, at: newlineRange)
    editor.typingAttributes = bodyAttrs
  }

  /// Paragraph range containing the current selection. Returns a zero-length
  /// range if the editor is empty.
  private func currentParagraphRange() -> NSRange {
    let text = editor.attributedText.string as NSString
    return text.paragraphRange(for: editor.selectedRange)
  }

  /// Line range containing the current selection. Narrower than
  /// `currentParagraphRange` — used for per-line toggles like checklist.
  /// A line break inside a paragraph (U+2028) doesn't end the line.
  private func currentLineRange() -> NSRange {
    let text = editor.attributedText.string as NSString
    return text.paragraphRange(for: editor.selectedRange)
  }

  /// Loads a UIImage from a file URI or bare path. Returns nil if the path
  /// doesn't resolve to a decodable image.
  private func loadImage(from uri: String) -> UIImage? {
    if let url = URL(string: uri), url.isFileURL {
      return UIImage(contentsOfFile: url.path)
    }
    return UIImage(contentsOfFile: uri)
  }

  private func refreshScriptureChips() {
    let refs = ScriptureRefParser.extract(from: editor.attributedText.string)
    chipStrip.update(with: refs)
    onScriptureRefs?(refs)
  }

  /// Sizes the overlay to the editor's scroll-view content and triggers a
  /// redraw. Mirrors the spike's `layoutOverlay` — the overlay is a subview
  /// of the scroll view so it scrolls with the content.
  private func layoutOverlay() {
    let contentSize = editor.scrollView.contentSize
    let editorWidth = editor.bounds.width
    lineDecorationOverlay.frame = CGRect(
      x: 0,
      y: 0,
      width: max(editorWidth, contentSize.width),
      height: max(contentSize.height, editor.bounds.height))
    lineDecorationOverlay.invalidate()
  }

  /// Immediately emits the current HTML, cancelling any pending debounce.
  /// Called on `willResignActive` to ensure content isn't lost when the user
  /// backgrounds the app within the 200ms debounce window.
  private func flushPendingHtml() {
    changeDebounceTimer?.cancel()
    changeDebounceTimer = nil
    changeDeadline = nil
    let html = getHtml()
    refreshScriptureChips()
    refreshEditorAccessibility()
    onChangeHtml?(html)
  }

  /// Debounced emission of `onChangeHtml`. Re-entering the 200ms window
  /// resets the timer so a burst of keystrokes produces a single emit, or one
  /// every `changeMaxWait` while the typing goes on.
  private func scheduleHtmlEmit() {
    changeDebounceTimer?.cancel()
    let timer = DispatchSource.makeTimerSource(queue: changeDebounceQueue)
    let latest = changeDeadline ?? .now() + Self.changeMaxWait
    changeDeadline = latest
    timer.schedule(deadline: min(.now() + Self.changeDebounceInterval, latest))
    timer.setEventHandler { [weak self] in
      DispatchQueue.main.async {
        guard let self = self else { return }
        // Clear the reference so the blur-flush gate can tell a pending
        // emit apart from an already-delivered one.
        self.changeDebounceTimer = nil
        self.changeDeadline = nil
        let html = self.getHtml()
        self.refreshScriptureChips()
        self.refreshEditorAccessibility()
        self.onChangeHtml?(html)
      }
    }
    changeDebounceTimer = timer
    timer.resume()
  }

  /// Throttled emission of `onEditorSelectionChange`. Emits immediately if
  /// outside the 16ms cooldown window; otherwise defers to the next window
  /// boundary so the last state in a burst is never dropped.
  ///
  /// Must be called from the main thread (Proton's delegate fires there).
  private func throttleSelectionEmit(_ state: [String: Any]) {
    let now = CACurrentMediaTime()
    let elapsed = now - lastSelectionEmitTime

    if elapsed >= Self.selectionThrottleInterval {
      // Outside cooldown — emit immediately
      lastSelectionEmitTime = now
      selectionThrottleWorkItem?.cancel()
      selectionThrottleWorkItem = nil
      onEditorSelectionChange?(state)
    } else {
      // Inside cooldown — schedule deferred emit at end of window
      selectionThrottleWorkItem?.cancel()
      let item = DispatchWorkItem { [weak self] in
        guard let self = self else { return }
        self.lastSelectionEmitTime = CACurrentMediaTime()
        self.onEditorSelectionChange?(state)
        self.selectionThrottleWorkItem = nil
      }
      selectionThrottleWorkItem = item
      let delay = Self.selectionThrottleInterval - elapsed
      DispatchQueue.main.asyncAfter(
        deadline: .now() + delay,
        execute: item)
    }
  }

  /// Re-queries the current selection state and emits it to JS.
  /// Call after commands that change formatting but don't move the cursor
  /// (e.g., toggleBold on empty selection), since `didChangeSelectionAt`
  /// only fires when the cursor position changes.
  private func refreshSelectionState() {
    let state = HtmlEncoder.querySelectionState(
      in: editor.attributedText,
      selectedRange: editor.selectedRange,
      typingAttributes: editor.typingAttributes)
    throttleSelectionEmit(state)
  }

  private func refreshEditorAccessibility() {
    let rawText = editor.attributedText.string
    let trimmed = rawText.trimmingCharacters(in: .whitespacesAndNewlines)
    // VoiceOver users hear the same prompt sighted users see in the empty
    // editor, not just "Empty" (WR-21).
    let placeholderPrompt = editor.placeholderText?.string
      .trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
    let value: String
    if trimmed.isEmpty {
      value = placeholderPrompt.isEmpty ? "Empty" : "Empty. \(placeholderPrompt)"
    } else {
      value = trimmed
    }
    let hint = editor.isEditable ? "Edits the note body" : "Shows the note body"

    editor.accessibilityLabel = "Note body"
    editor.accessibilityValue = value
    editor.accessibilityHint = hint

    applyTextViewAccessibility(in: editor, value: value, hint: hint)
  }

  private func applyTextViewAccessibility(in view: UIView, value: String, hint: String) {
    if let textView = view as? UITextView {
      textView.accessibilityLabel = "Note body"
      textView.accessibilityValue = value
      textView.accessibilityHint = hint
    }

    for subview in view.subviews {
      applyTextViewAccessibility(in: subview, value: value, hint: hint)
    }
  }

  @objc private func handleChecklistMarkerTap(_ gestureRecognizer: UITapGestureRecognizer) {
    let point = gestureRecognizer.location(in: editor)
    guard let charIndex = checklistLineCharIndex(for: point) else { return }
    toggleChecklist(at: charIndex)
  }

  private func checklistLineCharIndex(for viewPoint: CGPoint) -> Int? {
    guard viewPoint.x < Self.checklistMarkerHitZone else { return nil }
    let scrollOffset = editor.scrollView.contentOffset
    let textPoint = CGPoint(
      x: viewPoint.x + scrollOffset.x,
      y: viewPoint.y + scrollOffset.y)
    let textInput = editor.textInput
    guard let position = textInput.closestPosition(to: textPoint) else { return nil }
    let charIndex = textInput.offset(from: textInput.beginningOfDocument, to: position)
    let text = editor.attributedText.string as NSString
    guard charIndex >= 0, charIndex < text.length else { return nil }
    let lineRange = text.paragraphRange(for: NSRange(location: charIndex, length: 0))
    guard lineRange.length > 0 else { return nil }
    let attr = editor.attributedText.attribute(.listItem, at: lineRange.location, effectiveRange: nil)
    return (attr is ChecklistItem) ? charIndex : nil
  }

  func gestureRecognizer(
    _ gestureRecognizer: UIGestureRecognizer,
    shouldReceive touch: UITouch
  ) -> Bool {
    guard gestureRecognizer === checklistTapGesture else { return true }
    let viewPoint = touch.location(in: editor)
    return checklistLineCharIndex(for: viewPoint) != nil
  }

  /// Toggles the checked state of the checklist line containing `charIndex`.
  private func toggleChecklist(at charIndex: Int) {
    let text = editor.attributedText.string as NSString
    let safeIndex = min(max(0, charIndex), max(0, text.length - 1))
    let lineRange = text.paragraphRange(for: NSRange(location: safeIndex, length: 0))
    guard lineRange.length > 0 else { return }
    let rawAttr = editor.attributedText.attribute(
      .listItem,
      at: lineRange.location,
      effectiveRange: nil)
    guard var checklistItem = rawAttr as? ChecklistItem else { return }
    checklistItem.checked.toggle()
    editor.addAttribute(.listItem, value: checklistItem, at: lineRange)
    if checklistItem.checked {
      editor.addAttributes([
        .strikethroughStyle: NSUnderlineStyle.single.rawValue,
        .strikethroughColor: UnfoldColors.textMuted,
        .foregroundColor: UnfoldColors.textMuted,
      ], at: lineRange)
    } else {
      clearCheckedLine(in: lineRange)
      editor.addAttribute(.foregroundColor, value: UnfoldColors.text, at: lineRange)
    }
    lineDecorationOverlay.invalidate()
    scheduleHtmlEmit()
  }

  /// Walks the editor's attributed text, finds every `UnfoldPlaceholderAttachment`,
  /// and replaces its image with a freshly-drawn one resolved against the
  /// current trait collection. Triggered by theme changes.
  private func redrawPlaceholderAttachments() {
    let mutable = NSMutableAttributedString(attributedString: editor.attributedText)
    let fullRange = NSRange(location: 0, length: mutable.length)
    var didChange = false
    mutable.enumerateAttribute(.attachment, in: fullRange, options: []) { value, range, _ in
      guard let placeholder = value as? UnfoldPlaceholderAttachment else { return }
      let width = placeholder.bounds.width
      let height = placeholder.bounds.height
      placeholder.image = SampleImageGenerator.makeImage(
        width: width,
        height: height,
        caption: placeholder.caption,
        traits: rootView.traitCollection)
      mutable.removeAttribute(.attachment, range: range)
      mutable.addAttribute(.attachment, value: placeholder, range: range)
      didChange = true
    }
    if didChange {
      let savedSelection = editor.selectedRange
      editor.attributedText = mutable
      editor.selectedRange = savedSelection
    }
  }
}
