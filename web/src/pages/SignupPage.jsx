import { Navigate } from 'react-router-dom'

/** El registro vive en `/login` con transición; esta ruta mantiene enlaces antiguos. */
export default function SignupPage() {
  return <Navigate to="/login?mode=signup" replace />
}
