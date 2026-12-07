cask "eyb-desktop" do
  version "1.2.1"
  sha256 "d5d3d7d47ba43408b2fbe492d7ac42ad949c9ccf7d83a4a77d7eadf10d0fdaa5"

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
