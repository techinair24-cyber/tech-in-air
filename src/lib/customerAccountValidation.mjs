export function validateCustomerRegistration(values, consent) {
  if (!values || typeof values !== 'object') {
    return 'Enter valid account details.'
  }
  if (typeof values.fullName !== 'string' ||
      values.fullName.trim().length < 2 ||
      values.fullName.trim().length > 120) {
    return 'Enter your full name.'
  }
  if (typeof values.email !== 'string' ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) {
    return 'Enter a valid email address.'
  }
  if (typeof values.phone !== 'string' ||
      !/^\+[1-9]\d{7,14}$/.test(values.phone.trim())) {
    return 'Enter a mobile number with country code.'
  }
  if (typeof values.password !== 'string' || values.password.length < 8) {
    return 'Password must contain at least 8 characters.'
  }
  if (values.password !== values.confirmPassword) {
    return 'Passwords do not match.'
  }
  if (!consent?.terms || !consent?.privacy) {
    return 'Accept the Terms and Privacy Policy to continue.'
  }
  return null
}

export function isGoogleAuthEnabled(value) {
  return value === 'true'
}

export function validateCustomerProfileSetup(values, consent) {
  if (typeof values?.fullName !== 'string' ||
      values.fullName.trim().length < 2 ||
      values.fullName.trim().length > 120) {
    return 'Enter your full name.'
  }
  if (typeof values?.phone !== 'string' ||
      !/^\+[1-9]\d{7,14}$/.test(values.phone.trim())) {
    return 'Enter a mobile number with country code.'
  }
  if (!consent?.terms || !consent?.privacy) {
    return 'Accept the Terms and Privacy Policy to continue.'
  }
  return null
}
