export function passwordRequirements(value = '') {
  return [
    { label: 'At least 8 characters', met: value.length >= 8 },
    { label: 'At least one uppercase letter', met: /[A-Z]/.test(value) },
    { label: 'At least one number', met: /\d/.test(value) },
    { label: 'At least one special character (for example: ! @ #)', met: /[^A-Za-z0-9]/.test(value) },
  ]
}

export function meetsPasswordRequirements(value = '') {
  return passwordRequirements(value).every(requirement => requirement.met)
}
