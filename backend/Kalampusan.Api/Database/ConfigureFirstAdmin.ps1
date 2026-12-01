$ErrorActionPreference = 'Stop'

function Read-RequiredValue([string]$Prompt) {
    do { $value = (Read-Host $Prompt).Trim() } while ([string]::IsNullOrWhiteSpace($value))
    return $value
}

if (-not (Get-Command dotnet -ErrorAction SilentlyContinue)) { throw 'The dotnet command was not found. Install the .NET SDK, then try again.' }

Write-Host "`nFirst Admin account" -ForegroundColor Cyan
$fullName = Read-RequiredValue 'Full name'
$email = Read-RequiredValue 'Email address'
if ($email -notmatch '^[^\s@]+@[^\s@]+\.[^\s@]+$') { throw 'Enter a valid email address.' }

do { $accountType = (Read-Host 'Account type (Student, FacultyStaff, or Outsider)').Trim() }
while ($accountType -notin @('Student', 'FacultyStaff', 'Outsider'))

$department = $null
if ($accountType -ne 'Outsider') { $department = Read-RequiredValue 'Program or department' }

$passwordSecure = Read-Host 'Create Admin password (input is hidden)' -AsSecureString
$password = [System.Net.NetworkCredential]::new('', $passwordSecure).Password
$confirmSecure = Read-Host 'Confirm password (input is hidden)' -AsSecureString
$confirmPassword = [System.Net.NetworkCredential]::new('', $confirmSecure).Password
$passwordSecure.Dispose()
$confirmSecure.Dispose()

if ($password -cne $confirmPassword) { throw 'The passwords do not match.' }
if ($password.Length -lt 8 -or $password.Length -gt 64 -or $password -cnotmatch '^(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,64}$') {
    throw 'Use 8–64 characters with an uppercase letter, a number, and a special character.'
}

$projectDirectory = Split-Path -Parent $PSScriptRoot
Push-Location $projectDirectory
try {
    dotnet user-secrets set 'BootstrapAccounts:Enabled' 'false'
    if ($LASTEXITCODE -ne 0) { throw 'Could not disable account provisioning while saving the setup details.' }
    dotnet user-secrets set 'BootstrapAccounts:Admin:FullName' $fullName
    if ($LASTEXITCODE -ne 0) { throw 'Could not save the Admin name.' }
    dotnet user-secrets set 'BootstrapAccounts:Admin:Email' $email
    if ($LASTEXITCODE -ne 0) { throw 'Could not save the Admin email.' }
    dotnet user-secrets set 'BootstrapAccounts:Admin:AccountType' $accountType
    if ($LASTEXITCODE -ne 0) { throw 'Could not save the Admin account type.' }
    if ($department) {
        dotnet user-secrets set 'BootstrapAccounts:Admin:ProgramDepartment' $department
        if ($LASTEXITCODE -ne 0) { throw 'Could not save the Admin department.' }
    } else {
        dotnet user-secrets remove 'BootstrapAccounts:Admin:ProgramDepartment' | Out-Null
    }
    dotnet user-secrets set 'BootstrapAccounts:Admin:Password' $password
    if ($LASTEXITCODE -ne 0) { throw 'Could not save the Admin password.' }

    foreach ($key in @(
        'BootstrapAccounts:Operator:FullName',
        'BootstrapAccounts:Operator:Email',
        'BootstrapAccounts:Operator:AccountType',
        'BootstrapAccounts:Operator:ProgramDepartment',
        'BootstrapAccounts:Operator:Password'
    )) { dotnet user-secrets remove $key | Out-Null }

    dotnet user-secrets set 'BootstrapAccounts:Enabled' 'true'
    if ($LASTEXITCODE -ne 0) { throw 'Could not enable first-Admin provisioning.' }
    Write-Host "`nFirst Admin setup details saved. Stop any running API, then start it once to create the Admin account in the configured database." -ForegroundColor Green
}
finally {
    Pop-Location
    $password = $null
    $confirmPassword = $null
}
