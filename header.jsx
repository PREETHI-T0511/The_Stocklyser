
import {  Link } from "react-router-dom";
import { useNavigate } from 'react-router-dom';
import { useAuth } from './AuthContext';

function Header() {
 const { user, logout } = useAuth();
 const navigate = useNavigate();

 async function handleLogout(e) {
    e.preventDefault();
   try {
     await logout();
     navigate('/');
   } catch (error) {
     console.error('Logout failed:', error);
     alert(`Error: ${error.message}`);
   }
 }

  return (
    <div id="header">
      <Link to="/" id="home">Home</Link>
     {user ? (
        <a href="/" id="login_link" style={{ width: "200px" }} onClick={handleLogout}>
          <img id="loginimg" src="/login.png" alt="logout" />LOGOUT
        </a>
      ) : (
        <Link to="/login" id="login_link">
          <img id="loginimg" src="/login.png" alt="login" />LOGIN
        </Link>
      )}

    </div>
  );
}
export default Header;
