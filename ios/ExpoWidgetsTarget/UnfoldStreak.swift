import WidgetKit
import SwiftUI
internal import ExpoWidgets

/// "The lamp": one light, and a road from it to each of five places in the app.
/// It keeps the name of the streak widget it grew out of, so that placed ones stay.
struct UnfoldStreak: Widget {
  let name: String = "UnfoldStreak"

  private var families: [WidgetFamily] {
    var families: [WidgetFamily] = [.systemSmall, .systemMedium, .systemLarge, .accessoryInline, .accessoryRectangular, .accessoryCircular]
    if #available(iOS 27.0, *) {
      families.append(.systemExtraLargePortrait)
    }
    return families
  }

  var body: some WidgetConfiguration {
    StaticConfiguration(kind: name, provider: StoredProvider(name: name)) { entry in
      PictureView(entry: entry, folder: "Lamp", before: [.systemSmall, .accessoryCircular])
    }
    .configurationDisplayName("The lamp")
    .description("One light, and the way back to where you left off.")
    .supportedFamilies(families)
    // The drawing reaches the edges. The layout keeps its words clear of them.
    .contentMarginsDisabled()
  }
}
