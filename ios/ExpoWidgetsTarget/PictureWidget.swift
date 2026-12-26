import WidgetKit
import SwiftUI
internal import ExpoWidgets

/// What the widgets that draw over a picture share: "The hours", "Your sky", "By heart", "The lamp" and "Prayer lights".
struct PictureEntry: TimelineEntry {
  let date: Date
  /// The widget's size in points, which the layout places its drawing by.
  let size: CGSize
  /// What the app last stored for this moment.
  let stored: WidgetsTimelineEntry
  /// Shown in the gallery.
  var isPreview = false
}

/// The entries the app stored, each with the size to draw it in.
struct StoredProvider: TimelineProvider {
  private let stored: WidgetsTimelineProvider

  init(name: String) {
    stored = WidgetsTimelineProvider(name: name)
  }

  func placeholder(in context: Context) -> PictureEntry {
    PictureEntry(date: Date(), size: context.displaySize, stored: stored.placeholder(in: context))
  }

  func getSnapshot(in context: Context, completion: @escaping @Sendable (PictureEntry) -> Void) {
    let size = context.displaySize
    let empty = stored.placeholder(in: context)
    // Past midnight, that is the entry for the new day.
    stored.getTimeline(in: context) { timeline in
      let now = Date()
      let entry = timeline.entries.last(where: { $0.date <= now }) ?? timeline.entries.first ?? empty
      completion(PictureEntry(date: now, size: size, stored: entry))
    }
  }

  func getTimeline(in context: Context, completion: @escaping @Sendable (Timeline<PictureEntry>) -> Void) {
    let size = context.displaySize
    let empty = stored.placeholder(in: context)
    stored.getTimeline(in: context) { timeline in
      // Before the app's first opening nothing is stored.
      let entries = timeline.entries.isEmpty ? [empty] : timeline.entries
      completion(Timeline(entries: entries.map { PictureEntry(date: $0.date, size: size, stored: $0) }, policy: timeline.entries.isEmpty ? .never : timeline.policy))
    }
  }
}

/// The one entry the app stored, which a tap on the widget changes: "By heart" and "Prayer lights".
struct KeptProvider: TimelineProvider {
  private let stored: WidgetsTimelineProvider

  init(name: String) {
    stored = WidgetsTimelineProvider(name: name)
  }

  func placeholder(in context: Context) -> PictureEntry {
    PictureEntry(date: Date(), size: context.displaySize, stored: stored.placeholder(in: context))
  }

  func getSnapshot(in context: Context, completion: @escaping @Sendable (PictureEntry) -> Void) {
    current(in: context, completion: completion)
  }

  func getTimeline(in context: Context, completion: @escaping @Sendable (Timeline<PictureEntry>) -> Void) {
    current(in: context) { entry in
      // The same again at midnight, because on a new day words that were looked at
      // hide, and lamps that were prayed for burn low.
      let midnight = Calendar.current.dateInterval(of: .day, for: entry.date)?.end ?? entry.date.addingTimeInterval(24 * 60 * 60)
      let tomorrow = PictureEntry(date: midnight, size: entry.size, stored: entry.stored)
      completion(Timeline(entries: [entry, tomorrow], policy: .atEnd))
    }
  }

  /// Dated now, because what the app stored may be weeks old.
  private func current(in context: Context, completion: @escaping @Sendable (PictureEntry) -> Void) {
    let size = context.displaySize
    let isPreview = context.isPreview
    let empty = stored.placeholder(in: context)
    stored.getTimeline(in: context) { timeline in
      let now = Date()
      // The timeline of the large reading widget had two entries, now and midnight.
      let entry = timeline.entries.last(where: { $0.date <= now }) ?? timeline.entries.first ?? empty
      completion(PictureEntry(date: now, size: size, stored: entry, isPreview: isPreview))
    }
  }
}

struct PictureView: View {
  @Environment(\.self) private var environment
  /// Grows with the reader's own text size, as the app's faces do.
  @ScaledMetric(relativeTo: .body) private var hundred: CGFloat = 100
  let entry: PictureEntry
  /// The folder of pictures in the bundle, drawn by scripts/widget-art.
  let folder: String
  /// The families this widget had before it drew pictures.
  let before: [WidgetFamily]

  /// What the layout reads.
  private var layoutEnvironment: [String: Any] {
    var values = getWidgetEnvironment(environment: environment)
    values["timestamp"] = Int(entry.date.timeIntervalSince1970 * 1000)
    values["pictures"] = Bundle.main.url(forResource: folder, withExtension: nil)?.absoluteString
    values["width"] = Double(entry.size.width)
    values["height"] = Double(entry.size.height)
    values["textScale"] = Double(hundred) / 100
    values["preview"] = entry.isPreview
    // iOS covers text marked as private on a locked phone, but not what VoiceOver says.
    values["redacted"] = environment.redactionReasons.contains(.privacy)
    // Buttons work in widgets from iOS 17 on.
    if #available(iOS 17.0, *) {
      values["taps"] = true
    }
    return values
  }

  /// A tap on a button runs the layout once more, with the same values.
  private func text(of values: [String: Any]) -> String? {
    guard let data = try? JSONSerialization.data(withJSONObject: values) else { return nil }
    return String(data: data, encoding: .utf8)
  }

  var body: some View {
    // The app stores the layout when it opens. Until its first opening after an
    // update, the one stored is from before, which names no pictures.
    if let layout = WidgetsStorage.getString(forKey: "__expo_widgets_\(entry.stored.name)_layout"), layout.contains("pictures") {
      let values = layoutEnvironment
      WidgetsDynamicView(
        name: entry.stored.name,
        kind: .widget,
        node: evaluateLayout(layout: layout, props: entry.stored.props ?? [:], environment: values),
        entryIndex: entry.stored.entryIndex,
        environmentString: text(of: values)
      )
    } else if before.contains(environment.widgetFamily) {
      WidgetsEntryView(entry: entry.stored).modifier(SystemMargins())
    } else {
      Text("Open Unfold").modifier(SystemGround())
    }
  }
}

/// Gives back the margins that the widget turns off for its drawing.
private struct SystemMargins: ViewModifier {
  func body(content: Content) -> some View {
    if #available(iOS 17.0, *) {
      content.modifier(ContentMargins())
    } else {
      content
    }
  }

  @available(iOS 17.0, *)
  private struct ContentMargins: ViewModifier {
    @Environment(\.widgetContentMargins) private var margins

    func body(content: Content) -> some View {
      content.padding(margins)
    }
  }
}

/// iOS 17 shows a notice in place of a Home Screen widget that names no ground.
private struct SystemGround: ViewModifier {
  func body(content: Content) -> some View {
    if #available(iOS 17.0, *) {
      content.containerBackground(.background, for: .widget)
    } else {
      content
    }
  }
}
