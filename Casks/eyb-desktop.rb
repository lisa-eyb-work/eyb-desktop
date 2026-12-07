cask "eyb-desktop" do
  version "1.4.1"
  sha256 "156545cf28498c74205f8d9e9c2e6d8e24d5c4524b5814eb16316e7359c7c56b"

  url "https://github.com/lisa-eyb-work/eyb-desktop/releases/download/v#{version}/EYB-Desktop-mac.zip"
  name "EYB Desktop"
  desc "Animated pixel desktop wallpaper and widgets that follow the real sun"
  homepage "https://github.com/lisa-eyb-work/eyb-desktop"

  # The zip contains a folder holding the app bundle.
  app "EYB Desktop/EYB Desktop.app"

  caveats <<~EOS
    EYB Desktop is not signed with an Apple Developer ID, so the first launch
    needs right-click -> Open. If macOS refuses it, allow it in
    System Settings -> Privacy & Security.
  EOS
end
