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
      // Before The hours, this was a verse for the Lock Screen.
      PictureView(entry: entry, folder: "Hours", before: [.accessoryInline, .accessoryRectangular, .accessoryCircular])
    }
    .configurationDisplayName("The hours")
    .description("The light of your day, with a verse for each part of it.")
    .supportedFamilies(families)
    // The drawing reaches the edges. The layout keeps its words clear of them.
    .contentMarginsDisabled()
  }
}

struct HoursProvider: TimelineProvider {
  private let stored: WidgetsTimelineProvider

  init(name: String) {
    stored = WidgetsTimelineProvider(name: name)
  }

  func placeholder(in context: Context) -> PictureEntry {
    PictureEntry(date: Date(), size: context.displaySize, stored: stored.placeholder(in: context))
  }

  func getSnapshot(in context: Context, completion: @escaping @Sendable (PictureEntry) -> Void) {
    moments(from: Date(), count: 1, in: context) { completion($0[0]) }
  }

  func getTimeline(in context: Context, completion: @escaping @Sendable (Timeline<PictureEntry>) -> Void) {
    // Six pictures at a time stay well inside the memory a widget gets, and
    // WidgetKit asks again after the last.
    moments(from: Date(), count: 6, in: context) { completion(Timeline(entries: $0, policy: .atEnd)) }
  }

  /// Each moment with what the app stored for it: past midnight, that is the entry for the new day.
  private func moments(from now: Date, count: Int, in context: Context, completion: @escaping @Sendable ([PictureEntry]) -> Void) {
    let empty = stored.placeholder(in: context)
    let size = context.displaySize
    stored.getTimeline(in: context) { timeline in
      completion(HoursProvider.dates(from: now, count: count).map { date in
        PictureEntry(date: date, size: size, stored: timeline.entries.last(where: { $0.date <= date }) ?? timeline.entries.first ?? empty)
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
