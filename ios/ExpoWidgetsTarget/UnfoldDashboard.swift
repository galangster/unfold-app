import WidgetKit
import SwiftUI
internal import ExpoWidgets

/// "By heart": one verse, from which a few more words go at each of seven steps.
/// It keeps the name of the large reading widget it grew out of, so that placed ones stay.
struct UnfoldDashboard: Widget {
  let name: String = "UnfoldDashboard"

  private var families: [WidgetFamily] {
    var families: [WidgetFamily] = [.systemSmall, .systemMedium, .systemLarge, .accessoryInline, .accessoryRectangular, .accessoryCircular]
    if #available(iOS 27.0, *) {
      families.append(.systemExtraLargePortrait)
    }
    return families
  }

  var body: some WidgetConfiguration {
    StaticConfiguration(kind: name, provider: HeartProvider(name: name)) { entry in
      PictureView(entry: entry, folder: "Heart", before: [.systemLarge])
    }
    .configurationDisplayName("By heart")
    .description("A verse that hides a few more words as you learn it.")
    .supportedFamilies(families)
    // The drawing reaches the edges. The layout keeps its words clear of them.
    .contentMarginsDisabled()
  }
}

/// The one entry the app stored, which a tap on the widget changes.
struct HeartProvider: TimelineProvider {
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
      // The same again at midnight, because on a new day words that were looked at hide.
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
