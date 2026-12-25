import WidgetKit
import SwiftUI
internal import ExpoWidgets

/// "The hours": the day's light over the hills, with a verse for this part of the day.
/// The app stores what to show for now and for midnight, as for the other widgets.
/// This widget also moves between those two, because the sun does.
struct UnfoldVerse: Widget {
  let name: String = "UnfoldVerse"

  private var families: [WidgetFamily] {
    var families: [WidgetFamily] = [.systemSmall, .systemMedium, .systemLarge, .accessoryInline, .accessoryRectangular, .accessoryCircular]
    if #available(iOS 27.0, *) {
      families.append(.systemExtraLargePortrait)
    }
    return families
  }

  var body: some WidgetConfiguration {
    StaticConfiguration(kind: name, provider: HoursProvider(name: name)) { entry in
      HoursView(entry: entry)
    }
    .configurationDisplayName("The hours")
    .description("The light of your day, with a verse for each part of it.")
    .supportedFamilies(families)
    // The drawing reaches the edges. The layout keeps its words clear of them.
    .contentMarginsDisabled()
  }
}

struct HoursEntry: TimelineEntry {
  let date: Date
  /// What the app last stored for this moment.
  let stored: WidgetsTimelineEntry
}

struct HoursProvider: TimelineProvider {
  private let stored: WidgetsTimelineProvider

  init(name: String) {
    stored = WidgetsTimelineProvider(name: name)
  }

  func placeholder(in context: Context) -> HoursEntry {
    HoursEntry(date: Date(), stored: stored.placeholder(in: context))
  }

  func getSnapshot(in context: Context, completion: @escaping @Sendable (HoursEntry) -> Void) {
    moments(from: Date(), count: 1, in: context) { completion($0[0]) }
  }

  func getTimeline(in context: Context, completion: @escaping @Sendable (Timeline<HoursEntry>) -> Void) {
    // Six pictures at a time stay well inside the memory a widget gets, and
    // WidgetKit asks again after the last.
    moments(from: Date(), count: 6, in: context) { completion(Timeline(entries: $0, policy: .atEnd)) }
  }

  /// Each moment with what the app stored for it: past midnight, that is the entry for the new day.
  private func moments(from now: Date, count: Int, in context: Context, completion: @escaping @Sendable ([HoursEntry]) -> Void) {
    let empty = stored.placeholder(in: context)
    stored.getTimeline(in: context) { timeline in
      completion(HoursProvider.dates(from: now, count: count).map { date in
        HoursEntry(date: date, stored: timeline.entries.last(where: { $0.date <= date }) ?? timeline.entries.first ?? empty)
      })
    }
  }

  /// Now, and the half hours after it.
  static func dates(from now: Date, count: Int) -> [Date] {
    let half: TimeInterval = 30 * 60
    // Every time zone is a whole number of quarter hours from UTC, so the half
    // hour is counted from the start of the local hour.
    let hour = Calendar.current.dateInterval(of: .hour, for: now)?.start ?? now
    let next = hour.addingTimeInterval((floor(now.timeIntervalSince(hour) / half) + 1) * half)
    return [now] + (0..<(count - 1)).map { next.addingTimeInterval(Double($0) * half) }
  }
}

struct HoursView: View {
  @Environment(\.self) private var environment
  let entry: HoursEntry

  /// What the layout reads. `pictures` is the folder drawn by scripts/widget-art/draw-hours.mjs.
  private var layoutEnvironment: [String: Any] {
    var values = getWidgetEnvironment(environment: environment)
    values["timestamp"] = Int(entry.date.timeIntervalSince1970 * 1000)
    values["pictures"] = Bundle.main.url(forResource: "Hours", withExtension: nil)?.absoluteString
    return values
  }

  var body: some View {
    // The app stores the layout when it opens. Until its first opening after an
    // update, the one stored is the old Lock Screen verse, which names no pictures.
    if let layout = WidgetsStorage.getString(forKey: "__expo_widgets_\(entry.stored.name)_layout"), layout.contains("pictures") {
      WidgetsDynamicView(
        name: entry.stored.name,
        kind: .widget,
        node: evaluateLayout(layout: layout, props: entry.stored.props ?? [:], environment: layoutEnvironment)
      )
    } else if environment.widgetFamily.isOnLockScreen {
      WidgetsEntryView(entry: entry.stored).modifier(SystemMargins())
    } else {
      Text("Open Unfold").modifier(SystemGround())
    }
  }
}

private extension WidgetFamily {
  var isOnLockScreen: Bool {
    self == .accessoryInline || self == .accessoryRectangular || self == .accessoryCircular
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
