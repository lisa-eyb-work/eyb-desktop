cask "eyb-desktop" do
  version "1.2.0"
  sha256 "df1fa9a4b67d193d07f6819e5ca6cc84cb25f5d3b5a195dca7a23ae44ddd4285"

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
