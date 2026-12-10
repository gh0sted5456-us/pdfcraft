# GitHub's elevated runner defaults new files to the Administrators group owner.
# Use the account owner for this test process and its children, as normal desktop launches do.
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true') { throw 'This helper is only for the ephemeral GitHub runner' }
Add-Type -TypeDefinition @"
using System;
using System.ComponentModel;
using System.Diagnostics;
using System.Runtime.InteropServices;
public static class RunicCIFileOwner {
    [DllImport("advapi32.dll", SetLastError=true)]
    private static extern bool OpenProcessToken(IntPtr process, uint access, out IntPtr token);
    [DllImport("advapi32.dll", SetLastError=true)]
    private static extern bool SetTokenInformation(IntPtr token, int infoClass, IntPtr info, uint length);
    [DllImport("kernel32.dll")]
    private static extern bool CloseHandle(IntPtr handle);
    public static void Set(byte[] sid) {
        IntPtr token;
        using (var process = Process.GetCurrentProcess()) {
            if (!OpenProcessToken(process.Handle, 0x88, out token)) throw new Win32Exception(Marshal.GetLastWin32Error());
        }
        IntPtr sidData = Marshal.AllocHGlobal(sid.Length);
        IntPtr owner = Marshal.AllocHGlobal(IntPtr.Size);
        try {
            Marshal.Copy(sid, 0, sidData, sid.Length);
            Marshal.WriteIntPtr(owner, sidData);
            if (!SetTokenInformation(token, 4, owner, (uint)IntPtr.Size)) throw new Win32Exception(Marshal.GetLastWin32Error());
        } finally {
            Marshal.FreeHGlobal(owner);
            Marshal.FreeHGlobal(sidData);
            CloseHandle(token);
        }
    }
}
"@
$sid = [Security.Principal.WindowsIdentity]::GetCurrent().User
$bytes = [byte[]]::new($sid.BinaryLength)
$sid.GetBinaryForm($bytes,0)
[RunicCIFileOwner]::Set($bytes)
if ([Security.Principal.WindowsIdentity]::GetCurrent().Owner.Value -ne $sid.Value) { throw 'CI token owner was not set to its account' }
$probe = Join-Path $env:TEMP ("runic-owner-probe-" + [guid]::NewGuid().ToString('N'))
$previousProbe = $env:RUNIC_OWNER_PROBE
try {
    $env:RUNIC_OWNER_PROBE = $probe
    $code = '[IO.File]::WriteAllText($env:RUNIC_OWNER_PROBE,"owner probe"); (Get-Acl -LiteralPath $env:RUNIC_OWNER_PROBE).GetOwner([Security.Principal.SecurityIdentifier]).Value'
    $owner = & (Get-Process -Id $PID).Path -NoProfile -NonInteractive -Command $code
    if ($LASTEXITCODE -or $owner -ne $sid.Value) { throw 'Child process did not create an account-owned file' }
} finally {
    $env:RUNIC_OWNER_PROBE = $previousProbe
    if (Test-Path -LiteralPath $probe) { Remove-Item -LiteralPath $probe -Force }
}
Write-Output 'CI process and child-process default file ownership verified; access checks remain unchanged.'