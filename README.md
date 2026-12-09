# Funstagram

Funstagram is a full-stack social media web application built using the MERN stack. The app allows users to create accounts, edit profiles, upload media posts, like/comment/share posts, follow other users, receive notifications, and chat in real time.

## Features

- User registration and login (with OTP verification & Google OAuth)
- JWT-based authentication
- Create posts with captions
- Upload photos and videos
- Like and unlike posts
- Comment on posts
- Delete own posts
- Follow and unfollow users
- Suggested users
- View other users' profiles
- View followers and following count
- Edit profile information
- Upload profile picture and cover picture
- Real-time notifications
- Real-time messaging using Socket.IO

## Tech Stack

### Frontend
- React.js
- Redux
- React Router
- Axios
- Tailwind CSS
- Material UI Icons
- Socket.IO Client

### Backend
- Node.js
- Express.js
- MongoDB
- Mongoose
- Redis (`ioredis`, `@socket.io/redis-adapter`)
- JWT
- Bcrypt
- Multer
- Socket.IO

## Running with Docker

Run the full stack (`nginx`, `server`, `mongo`, and `redis`) using Docker Compose:

```bash
docker compose up --build -d
```

Central Nginx gateway (`http://localhost`):
- **`/`**: Serves the built React client SPA directly
- **`/api/*`**: Proxied to backend Express server (`/api/health` -> `/health`)
- **`/socket.io/*`**: Proxied to Socket.IO (WebSocket + polling)
- **`/images/*`**: Proxied to backend uploaded images
- **MongoDB**: `localhost:27017`
- **Redis**: `localhost:6379`

To run only Redis for local Node development:

```bash
docker compose up -d redis
```

## Folder Structure

```text
Funstagram
│
├── client
│   ├── public
│   └── src
│       ├── api
│       ├── actions
│       ├── Components
│       ├── Pages
│       ├── reducers
│       ├── store
│       └── utils
│
└── Server
    ├── Controllers
    ├── Middleware
    ├── Models
    ├── Routes
    ├── Socket
    ├── public
    └── index.js
```
