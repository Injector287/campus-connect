// Admin section layout wrapping all `/admin/*` routes in the shared AdminShell navigation.
import AdminShell from './AdminShell';

export default function AdminLayout({ children }) {
  return <AdminShell>{children}</AdminShell>;
}
