cask "eyb-desktop" do
  version "1.4.2"
  sha256 "2097d5af009092f832bc06ea0ce9dbafa659e38c8de76ae77fcdda16cebcbe45"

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
