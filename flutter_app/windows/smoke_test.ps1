# 安裝後實際開啟程式，關掉它，再看鬧鐘時間到時會不會自己打開。只在打包用的 Windows 電腦上執行。
$ErrorActionPreference = 'Stop'
$out = New-Item -ItemType Directory -Force build\smoke
Add-Type -AssemblyName System.Windows.Forms, System.Drawing

function Save-Screen($name) {
  $area = [System.Windows.Forms.SystemInformation]::VirtualScreen
  $image = New-Object System.Drawing.Bitmap $area.Width, $area.Height
  [System.Drawing.Graphics]::FromImage($image).CopyFromScreen($area.Location, [System.Drawing.Point]::Empty, $area.Size)
  $image.Save("$out\$name.png")
}
Add-Type -Namespace Native -Name Window -MemberDefinition @'
[StructLayout(LayoutKind.Sequential)] public struct POINT { public int X, Y; }
[DllImport("user32.dll")] static extern IntPtr WindowFromPoint(POINT p);
[DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
public static uint ProcessAt(int x, int y) {
  uint pid; GetWindowThreadProcessId(WindowFromPoint(new POINT { X = x, Y = y }), out pid); return pid;
}
'@
function Get-App { Get-CimInstance Win32_Process -Filter "Name='starwish.exe'" }

Start-Process build\installer\StarwishSetup.exe '/VERYSILENT /SUPPRESSMSGBOXES' -Wait
$exe = "$env:LOCALAPPDATA\Programs\Starwish\starwish.exe"

# 放一筆兩分多鐘後會響的待辦
$at = (Get-Date).AddMinutes(3)
$at = $at.AddSeconds(-$at.Second)
$todo = @{ id = 'smoke'; summary = 'Smoke test'; dtstart = $at.ToString('yyyy-MM-ddTHH:mm')
  valarm = @(@{ trigger = '-PT0M'; action = 'AUDIO' }) }
$prefs = @{ 'flutter.sw_lang' = 'zh-TW'; 'flutter.sw_lang_chosen' = $true; 'flutter._sw_onboarded' = $true
  'flutter.starwish_todos' = (ConvertTo-Json @($todo) -Depth 5 -Compress) }
$folder = New-Item -ItemType Directory -Force "$env:APPDATA\com.lexh\starwish"
[IO.File]::WriteAllText("$folder\shared_preferences.json", ($prefs | ConvertTo-Json -Compress))

$app = Start-Process $exe -PassThru
Start-Sleep 20
if ($app.HasExited) { throw "程式開啟後就結束了（$($app.ExitCode)）" }
Save-Screen 'opened'
schtasks /query /tn 'Starwish Alarm' /xml | Out-File "$out\task.xml"
if ($LASTEXITCODE) { throw '沒有建立鬧鐘的排程工作' }

Start-Process $exe
Start-Sleep 3
if (@(Get-App).Count -ne 1) { throw '同時開了兩個程式' }

Stop-Process $app.Id -Force
# 開一個別的視窗並放到最前面，確認響鈴畫面不會被蓋住
Start-Process notepad -WindowStyle Maximized
Start-Sleep ([Math]::Max(1, ($at - (Get-Date)).TotalSeconds + 1))
Save-Screen 'toast'
Start-Sleep 14
Save-Screen 'ringing'
$ringing = @(Get-App)
if (!$ringing) { throw '時間到了，程式沒有自己打開' }
$screen = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea
if ([Native.Window]::ProcessAt($screen.Width / 2, $screen.Height / 2) -ne $ringing[0].ProcessId) { throw '響鈴視窗被別的視窗蓋住了' }
$delay = [Math]::Round(($ringing[0].CreationDate - $at).TotalSeconds, 1)
"鬧鐘設定 $at，程式在 $delay 秒後打開：$($ringing[0].CommandLine)" | Tee-Object "$out\result.txt"
Stop-Process $ringing[0].ProcessId -Force
