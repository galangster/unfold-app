import WidgetKit
import SwiftUI
internal import ExpoWidgets

/// "Your sky": each day of the series is a star, and the stars become a picture from scripture.
/// It keeps the name of the reading widget it grew out of, so that placed ones stay.
struct UnfoldToday: Widget {
  let name: String = "UnfoldToday"

  private var families: [WidgetFamily] {
    var families: [WidgetFamily] = [.systemSmall, .systemMedium, .systemLarge, .accessoryInline, .accessoryRectangular, .accessoryCircular]
    if #available(iOS 27.0, *) {
      families.append(.systemExtraLargePortrait)
    }
    return families
  }

  var body: some WidgetConfiguration {
    StaticConfiguration(kind: name, provider: SkyProvider(name: name)) { entry in
      PictureView(entry: entry, folder: "Sky", before: [.systemMedium])
    }
    .configurationDisplayName("Your sky")
    .description("Every day you read adds a star to a picture from scripture.")
    .supportedFamilies(families)
    // The drawing reaches the edges. The layout keeps its words clear of them.
    .contentMarginsDisabled()
  }
}

/// The entries the app stored, each with the size to draw it in.
struct SkyProvider: TimelineProvider {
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
