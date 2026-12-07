import express from 'express';
import mongoose from 'mongoose';
import bodyParser from 'body-parser';
import cors from 'cors';
import dotenv from 'dotenv';
import { createServer } from 'http';
import AuthRoute from './Routes/AuthRoute.js';
import UserRoute from './Routes/UserRoute.js';
import PostRoute from './Routes/PostRoute.js';
import UploadRoute from './Routes/UploadRoute.js';
import NotificationRoute from './Routes/NotificationRoute.js';
import ConversationRoute from './Routes/ConversationRoute.js';
import MessageRoute from './Routes/MessageRoute.js';
import { initSocket } from './Socket/socket.js';
import requestLogger from './Middleware/requestLogger.js';
import { createLogger } from './utils/logger.js';

const logger = createLogger('server');

// Routes
const app = express();
const server = createServer(app);
initSocket(server);


// to serve images for public (public folder)
app.use(express.static('public'));
app.use('/images', express.static('images'));


// MiddleWare
app.use(bodyParser.json({ limit: "30mb", extended: true }));
app.use(bodyParser.urlencoded({ limit: "30mb", extended: true }));
app.use(cors());
app.use(requestLogger);

dotenv.config();

mongoose.connect
    (process.env.MONGO_DB, { useNewUrlParser: true, useUnifiedTopology: true }
    ).then(() => {
        logger.info('Connected to MongoDB');
        server.listen(process.env.PORT, () =>
            logger.info(`Server listening on port ${process.env.PORT}`)
        );
    }).catch((error) =>
        logger.error('Failed to connect to MongoDB', { error })
    )


// uses of routes

app.use('/auth', AuthRoute);
app.use('/user', UserRoute);
app.use('/post', PostRoute);
app.use('/upload', UploadRoute);
app.use('/notification', NotificationRoute);
app.use('/conversation', ConversationRoute);
app.use('/message', MessageRoute);
