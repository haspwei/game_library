import DangerZone from '../components/DangerZone.jsx'
import PasswordForm from '../components/PasswordForm.jsx'
import ProfileDetails from '../components/ProfileDetails.jsx'
import ProfilePhoto from '../components/ProfilePhoto.jsx'
import './ProfilePage.css'

// Налаштування профілю. Сторінка закрита ProtectedRoute, тому користувач тут завжди є
export default function ProfilePage() {
  return (
    <div className="profile">
      <div className="container">
        <h1 className="profile-title">Profile</h1>
        <p className="profile-subtitle">Manage your photo, account details and password.</p>

        <ProfilePhoto />
        <ProfileDetails />
        <PasswordForm />
        <DangerZone />
      </div>
    </div>
  )
}