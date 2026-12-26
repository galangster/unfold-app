import WidgetKit
import SwiftUI
internal import ExpoWidgets

/// "Prayer lights": a lamp for each open prayer, which a tap makes bright until midnight.
struct UnfoldPrayers: Widget {
  let name: String = "UnfoldPrayers"

  private var families: [WidgetFamily] {
    var families: [WidgetFamily] = [.systemSmall, .systemMedium, .systemLarge, .accessoryInline, .accessoryRectangular, .accessoryCircular]
    if #available(iOS 27.0, *) {
      families.append(.systemExtraLargePortrait)
    }
    return families
  }

  var body: some WidgetConfiguration {
    StaticConfiguration(kind: name, provider: KeptProvider(name: name)) { entry in
      PictureView(entry: entry, folder: "Prayers", before: [])
    }
    .configurationDisplayName("Prayer lights")
    .description("A lamp for each of your prayers. Tap it as you pray.")
    .supportedFamilies(families)
    // The drawing reaches the edges. The layout keeps its words clear of them.
    .contentMarginsDisabled()
  }
}
