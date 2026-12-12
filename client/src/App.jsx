import { useSelector } from 'react-redux';
import './App.css';
import Auth from './Pages/auth/Auth';
import Home from './Pages/home/Home';
import Profile from './Pages/profile/Profile';
import Chat from './Pages/chat/Chat';
import Notifications from './Pages/notifications/Notifications';
import Navbar from './Components/Navbar/Navbar';
import MessengerDock from './Components/Messenger/MessengerDock';
import CallOverlay from './Components/Messenger/CallOverlay';
import { Routes, Route, Navigate } from 'react-router-dom';
import { SocketProvider } from './context/SocketContext';
import { MessengerProvider } from './context/MessengerContext';
import { CallProvider } from './context/CallContext';

function App() {
  const user = useSelector((state) => state.authReducer.authData);

  return (
    <SocketProvider user={user?.user} token={user?.token}>
      <MessengerProvider user={user?.user}>
        <CallProvider user={user?.user}>
          <div className="min-h-screen bg-fbBg text-fbText pb-16 md:pb-0">
            {user && <Navbar />}

            <Routes>
              <Route path="/" element={user ? <Navigate to="home" /> : <Navigate to="auth" />} />
              <Route path="/home" element={user ? <Home /> : <Navigate to="../auth" />} />
              <Route path="/auth" element={user ? <Navigate to="../home" /> : <Auth />} />
              <Route path="/profile/:id" element={user ? <Profile /> : <Navigate to="../auth" />} />
              <Route path="/notifications" element={user ? <Notifications /> : <Navigate to="../auth" />} />
              <Route path="/chat" element={user ? <Chat /> : <Navigate to="../auth" />} />
            </Routes>

            {user && <MessengerDock />}
            {user && <CallOverlay />}
          </div>
        </CallProvider>
      </MessengerProvider>
    </SocketProvider>
  );
}

export default App;
