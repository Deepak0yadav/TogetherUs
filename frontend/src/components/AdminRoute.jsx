import { Navigate } from 'react-router-dom';

function AdminRoute({ children }) {
  let user = null;
  try {
    user = JSON.parse(localStorage.getItem('user'));
    if (!user) {
      const persisted = localStorage.getItem('togetherUs-auth');
      if (persisted) {
        user = JSON.parse(persisted)?.user || null;
      }
    }
  } catch {
    user = null;
  }

  if (!user?.isAdmin) {
    return <Navigate to="/admin/login" replace />;
  }

  return children;
}

export default AdminRoute;
