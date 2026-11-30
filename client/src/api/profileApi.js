import { apiDelete, apiPatch, apiPut } from './http.js'

// Зміна нікнейма й пошти: { username, email, currentPassword }.
// currentPassword потрібен лише при зміні пошти. Повертає { user }
export function updateProfile(data) {
  return apiPatch('/api/profile', data)
}

// Зміна пароля: { currentPassword, newPassword, confirmPassword }.
// Повертає { token, user }, новий токен треба зберегти
export function changePassword(data) {
  return apiPut('/api/profile/password', data)
}

// Завантаження фото (JPG або PNG до 2 МБ). Повертає { user }
export function uploadAvatar(file) {
  const form = new FormData()
  form.append('avatar', file)
  return apiPut('/api/profile/avatar', form)
}

// Прибирає фото. Повертає { user }
export function removeAvatar() {
  return apiDelete('/api/profile/avatar')
}

// Видалення акаунта з підтвердженням паролем. Відповідь без тіла
export function deleteAccount(password) {
  return apiDelete('/api/profile', { password })
}