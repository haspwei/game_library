// Поля користувача, які можна віддавати клієнту. Хеш пароля та лічильники входу сюди не входять
export function toPublicUser(user) {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    avatarUrl: user.avatarUrl,
    role: user.role,
    createdAt: user.createdAt,
  };
}