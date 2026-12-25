import WidgetKit
import SwiftUI
internal import ExpoWidgets

/// What the widgets that draw over a picture share: "The hours", "Your sky" and "By heart".
struct PictureEntry: TimelineEntry {
  let date: Date
  /// The widget's size in points, which the layout places its drawing by.
  let size: CGSize
  /// What the app last stored for this moment.
  let stored: WidgetsTimelineEntry
  /// Shown in the gallery.
  var isPreview = false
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
