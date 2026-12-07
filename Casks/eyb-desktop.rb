cask "eyb-desktop" do
  version "1.3.3"
  sha256 "fc480095a99e1126991db027e7234b9de4e596ea82bc8bfa9aab1f58360082cd"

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
