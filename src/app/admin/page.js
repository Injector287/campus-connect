// Admin root index (`/admin`): immediately redirects to `/admin/users`.
import { redirect } from 'next/navigation';

export default function AdminIndex() {
  redirect('/admin/users');
}
