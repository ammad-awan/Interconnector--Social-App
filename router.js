const express = require("express");
const router = express.Router();


const userController = require("./controller/userControllers");
const postController = require("./controller/postControllers");
const messageController = require("./controller/messageControllers")
const videoController = require("./controller/videoControllers")
const clipController = require("./controller/clipControllers")
const followController = require("./controller/followControllers")
const subscribeController = require("./controller/subscribeControllers")
const likeController = require("./controller/likeControllers")
const notificationController = require("./controller/notificationControllers")

// Routes for user
router.get("/", userController.home);
router.get("/signup", userController.viewSignUpScreen);
router.post("/signup", userController.signup);
router.get("/login", userController.viewLoginScreen);
router.post("/login", userController.login);
router.post("/logout", userController.logout);

//Routes for Switch account
router.get("/switchAccount", userController.mustBeLoggedin, userController.viewSwitchAccountScreen);
router.get("/about-us", userController.viewAboutUsScreen);
router.get("/report-an-issue", userController.mustBeLoggedin, userController.viewReportIssueScreen);

// Profile-related routes
router.get("/profile/:username", userController.ifUserExists, userController.sharedProfileData, userController.profilePostsScreen);
router.get("/profile/:username/videos", userController.ifUserExists, userController.sharedProfileData, userController.profileVideosScreen);
router.get("/profile/:username/clips", userController.ifUserExists, userController.sharedProfileData, userController.profileClipsScreen);
router.get("/profile/:username/followers", userController.ifUserExists, userController.sharedProfileData, userController.profileFollowersScreen)
router.get("/profile/:username/following", userController.ifUserExists, userController.sharedProfileData, userController.profileFollowingScreen)
router.get("/profile/:username/subscribers", userController.ifUserExists, userController.sharedProfileData, userController.profileSubscribersScreen)
router.get("/profile/:username/subscribed", userController.ifUserExists, userController.sharedProfileData, userController.profileSubscribedScreen)

// Routes for posts
router.get("/create-buttons", userController.mustBeLoggedin, postController.viewCreateScreen);
router.get("/create-text-post", userController.mustBeLoggedin, postController.viewCreateTextPostScreen);
router.get("/create-post-media", userController.mustBeLoggedin, postController.viewCreateMediaScreen);
router.get("/create-video", userController.mustBeLoggedin, videoController.viewCreateVideoScreen);
router.get("/create-clip", userController.mustBeLoggedin, clipController.viewCreateClipScreen);

router.post("/create-text-post", userController.mustBeLoggedin,postController.create)
router.post("/create-post-media", userController.mustBeLoggedin, postController.handleFileUpload, postController.createMediaPost);
router.post("/create-video", userController.mustBeLoggedin, videoController.handleFileUpload, videoController.createVideo);
router.post("/create-clip", userController.mustBeLoggedin, clipController.handleFileUpload, clipController.createClip);

router.get("/post/:id", postController.viewSingle);
router.post('/post/:id/like', likeController.addLike);
router.delete('/post/:id/like', likeController.removeLike);
router.get("/post/:postId/likes", likeController.showLikesPage);

router.get("/video/:id", videoController.viewSingleVideo);
router.get("/clip/:id", clipController.viewSingleClip);
router.get("/clip/:id", clipController.viewSingleClip);

//edit, delete a post 
router.get("/post/:id/edit", userController.mustBeLoggedin, postController.viewEditScreen);
router.post("/post/:id/edit", userController.mustBeLoggedin, postController.edit);
router.post("/post/:id/delete", userController.mustBeLoggedin, postController.delete);
//edit, delete a video
router.get("/video/:id/edit", userController.mustBeLoggedin, videoController.viewEditVideoScreen);
router.post("/video/:id/edit", userController.mustBeLoggedin, videoController.editVideo);
router.post("/video/:id/delete", userController.mustBeLoggedin, videoController.deleteVideo);
//edit, delete a clip
router.get("/clip/:id/edit", userController.mustBeLoggedin, clipController.viewEditClipScreen);
router.post("/clip/:id/edit", userController.mustBeLoggedin, clipController.editClip);
router.post("/clip/:id/delete", userController.mustBeLoggedin, clipController.deleteClip);

// Search routes for post, video and clip
router.post("/search", postController.search)
router.post("/searchVideos", videoController.searchVideos)
router.post("/searchClips", clipController.searchClips)

// Routes for videos and clips
router.get("/videos", userController.mustBeLoggedin, userController.videosFromSubscribers)
router.get("/clips", userController.mustBeLoggedin, userController.clipsFromSubscribers)
router.get("/notifications", userController.mustBeLoggedin, notificationController.viewNotificationsScreen);

// Routes for Messages
router.get("/messages", userController.mustBeLoggedin, messageController.viewMessageScreen)
router.get('/messages/:id', userController.mustBeLoggedin, messageController.viewMessages);
router.get('/chat/:username', userController.mustBeLoggedin, userController.ifUserExists, userController.sharedProfileData, userController.chatMessagesScreen);
router.get('/:receiverId',  userController.mustBeLoggedin, messageController.getMessages);
router.post('/send', userController.mustBeLoggedin, messageController.sendMessage);


// // Follow related routes
router.post("/addFollow/:username", userController.mustBeLoggedin, followController.addFollow)
router.post("/removeFollow/:username", userController.mustBeLoggedin, followController.removeFollow)


// // Subscribe related routes
router.post("/subscribe/:username", userController.mustBeLoggedin, subscribeController.subscribe)
router.post("/unSubscribe/:username", userController.mustBeLoggedin, subscribeController.unSubscribe)

// Follow related routes
router.post("/addFollow/:username", userController.mustBeLoggedin, followController.addFollow)
router.post("/removeFollow/:username", userController.mustBeLoggedin, followController.removeFollow)

module.exports = router;
