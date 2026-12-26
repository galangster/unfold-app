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
    StaticConfiguration(kind: name, provider: StoredProvider(name: name)) { entry in
      PictureView(entry: entry, folder: "Sky", before: [.systemMedium])
    }
    .configurationDisplayName("Your sky")
    .description("Every day you read adds a star to a picture from scripture.")
    .supportedFamilies(families)
    // The drawing reaches the edges. The layout keeps its words clear of them.
    .contentMarginsDisabled()
  }
}
