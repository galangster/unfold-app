import CoreHaptics
import ExpoModulesCore

/// Plays one curve of vibration with taps along it. A new one replaces the last, so the hand never feels two at once.
public class SwellModule: Module {
  private let queue = DispatchQueue(label: "daybreak.swell", qos: .userInteractive)
  private var engine: CHHapticEngine?
  private var player: CHHapticPatternPlayer?
  private var hits: CHHapticPatternPlayer?

  public func definition() -> ModuleDefinition {
    Name("Swell")

    Function("isSupported") { () -> Bool in
      return CHHapticEngine.capabilitiesForHardware().supportsHaptics
    }

    // curve: [seconds, strength 0...1] in order, up to 16 points. taps: [seconds, strength, sharpness].
    Function("play") { (curve: [[Double]], taps: [[Double]]) in
      self.queue.async { self.play(curve: curve, taps: taps) }
    }

    Function("stop") {
      self.queue.async { self.halt() }
    }

    OnAppEntersBackground {
      self.queue.async {
        self.halt()
        self.engine?.stop(completionHandler: nil)
      }
    }
  }

  private func halt() {
    try? player?.stop(atTime: CHHapticTimeImmediate)
    try? hits?.stop(atTime: CHHapticTimeImmediate)
    player = nil
    hits = nil
  }

  private func ready() throws -> CHHapticEngine {
    if let engine = engine {
      return engine
    }
    let made = try CHHapticEngine()
    made.playsHapticsOnly = true
    made.isAutoShutdownEnabled = true
    made.resetHandler = { [weak self] in
      self?.queue.async {
        self?.player = nil
        self?.engine = nil
      }
    }
    engine = made
    return made
  }

  private func play(curve: [[Double]], taps: [[Double]]) {
    guard CHHapticEngine.capabilitiesForHardware().supportsHaptics else { return }
    halt()
    var events: [CHHapticEvent] = []
    var curves: [CHHapticParameterCurve] = []
    let points = curve.filter { $0.count >= 2 }.prefix(16)
    if let last = points.last, last[0] > 0 {
      events.append(CHHapticEvent(
        eventType: .hapticContinuous,
        parameters: [
          CHHapticEventParameter(parameterID: .hapticIntensity, value: 1),
          CHHapticEventParameter(parameterID: .hapticSharpness, value: 0.08)
        ],
        relativeTime: 0,
        duration: last[0]
      ))
      curves.append(CHHapticParameterCurve(
        parameterID: .hapticIntensityControl,
        controlPoints: points.map {
          CHHapticParameterCurve.ControlPoint(relativeTime: $0[0], value: Float($0[1]))
        },
        relativeTime: 0
      ))
    }
    do {
      let running = try ready()
      try running.start()
      if !events.isEmpty {
        let swell = try running.makePlayer(with: CHHapticPattern(events: events, parameterCurves: curves))
        try swell.start(atTime: CHHapticTimeImmediate)
        player = swell
      }
      // Taps play apart from the swell, because its curve would soften them too.
      let marks = taps.filter { $0.count >= 3 }.map { tap in
        CHHapticEvent(
          eventType: .hapticTransient,
          parameters: [
            CHHapticEventParameter(parameterID: .hapticIntensity, value: Float(tap[1])),
            CHHapticEventParameter(parameterID: .hapticSharpness, value: Float(tap[2]))
          ],
          relativeTime: tap[0]
        )
      }
      if !marks.isEmpty {
        let played = try running.makePlayer(with: CHHapticPattern(events: marks, parameters: []))
        try played.start(atTime: CHHapticTimeImmediate)
        hits = played
      }
    } catch {
      engine = nil
      player = nil
    }
  }
}
