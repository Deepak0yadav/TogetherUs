import { HeartHandshake, MessagesSquare, DoorOpen } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuthStore } from "../store/authStore";

export default function Home() {
  const user = useAuthStore(s => s.user);
  return (
    <div className="access-center">
      <section className="auth-split">
        <div className="auth-art" />
        <div className="auth-body">
          <h1>Start with a hello.</h1>
          <ul className="welcome-list">
            <li><HeartHandshake />Create a dating profile when you’re ready.</li>
            <li><MessagesSquare />Chat when you both like each other.</li>
            <li><DoorOpen />Already know someone? Share a room code without making a profile.</li>
          </ul>
          <Link className="access-primary" to={user ? "/home" : "/register"}>{user ? "Open TogetherUs" : "Create account"}</Link>
          {!user && <Link className="access-secondary" to="/login">Log in</Link>}
        </div>
      </section>
    </div>
  );
}
