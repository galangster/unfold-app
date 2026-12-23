Pod::Spec.new do |s|
  s.name           = 'Swell'
  s.version        = '1.0.0'
  s.summary        = 'Vibration that swells and fades with the light'
  s.description    = 'Plays a Core Haptics curve with taps along it'
  s.author         = 'Unfold'
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks     = 'CoreHaptics'
  s.source_files   = '**/*.swift'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
