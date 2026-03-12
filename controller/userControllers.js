const User = require("../models/User")
const Post = require("../models/Post")
const Video = require("../models/Video")
const Clip = require("../models/Clip")
const Follow = require("../models/Follow")
const Subscribe = require("../models/Subscribe")
const Like = require("../models/Like")
const Message = require("../models/Message")

exports.sharedProfileData = async function(req, res, next) {
  let isVisitorProfile = false
  let isFollowing = false
  let isSubscribed = false
  if (req.session.user) {
    isFollowing = await Follow.isVisitorFollowing(req.profileUser._id, req.visitorId)
    isSubscribed = await Subscribe.isVisitorSubscribed(req.profileUser._id, req.visitorId)
    isVisitorProfile = req.profileUser._id.equals(req.visitorId)
  }
  req.isVisitorProfile = isVisitorProfile
  req.isFollowing = isFollowing
  req.isSubscribed = isSubscribed
  // retrieve post, follower, following, subscribers and subscribed
  let postsCountPromise = Post.countPostsByAuthor(req.profileUser._id)
  let videosCountPromise = Video.countVideosByAuthor(req.profileUser._id)
  let clipsCountPromise = Clip.countClipsByAuthor(req.profileUser._id)
  let followersCountPromise = Follow.countFollowersById(req.profileUser._id)
  let followingCountPromise = Follow.countFollowingById(req.profileUser._id)
  let subscribersCountPromise = Subscribe.countSubscribersById(req.profileUser._id)
  let subscribedCountPromise = Subscribe.countSubscribedById(req.profileUser._id)
  let [postCount, videoCount, clipCount, followerCount, followingCount, subscriberCount, subscribedCount] = await Promise.all([postsCountPromise, videosCountPromise, clipsCountPromise, followersCountPromise, followingCountPromise, subscribersCountPromise, subscribedCountPromise])
  
  req.postCount = postCount
  req.videoCount = videoCount
  req.clipCount = clipCount
  req.followerCount = followerCount
  req.followingCount = followingCount
  req.subscriberCount = subscriberCount
  req.subscribedCount = subscribedCount
  
  next()
}

exports.mustBeLoggedin = function(req, res, next){
  if(req.session.user){
    next()
  } else {
    req.flash("errors", "You must be loggedin to perform this action")
    req.session.save(function(){
      res.redirect("/")
    })
  }
}

exports.viewLoginScreen = function(req, res) {
  res.render("log-in", {title: `Login Page`})
}

exports.login = function(req, res){
  let user = new User(req.body)
  user.login().then(function(result){
    console.log(user.data)
    req.session.user = {avatar: user.avatar, username: user.data.username, _id: user.data._id}
    req.session.save(function(){
      res.redirect("/")
    })
  }).catch(function(err){
    req.flash("errors", err)
    req.session.save(function(){
      res.redirect("/login")
    })
  })
}

exports.logout = function(req, res){
  console.log("Logout function called"); // Debugging log
  req.session.destroy(function(){
    res.redirect("/")
  }) 
}

exports.viewSignUpScreen = function(req, res) {
  res.render("sign-up", {
    regErrors: req.flash("regErrors"),
    title: `Signup Page`
  })
}

exports.signup = function(req, res){
    let user = new User(req.body)
    user.signup().then(() => {
      req.session.user = {username: user.data.username, avatar: user.avatar, _id : user.data._id}
      req.session.save(function(){
        res.redirect("/")
      })
    }).catch((regErrors) => {
    regErrors.forEach(function(error){
     req.flash("regErrors", error)
     })
     req.session.save(function(){
      res.redirect("/signup")
    })
    })
}

exports.viewSwitchAccountScreen = function(req, res) {
  res.render("switch-account", {title: `Switch Account`})
}
exports.viewAboutUsScreen =function(req, res) {
  res.render("about-us", {title: `About Us Page`})
}
// Route to render the Report an Issue page
exports.viewReportIssueScreen = function(req, res) {
  try {
      // If no specific data is needed for the page, send the page directly
      res.render('report-an-issue', { messages: [] }); // Assuming your template is named 'report-an-issue.ejs'
  } catch (error) {
      console.error(error);
      res.status(500).json({ success: false, error: "Failed to fetch messages" });
  }
};




// Data for Homedashboard
exports.getUserDataByPostId = async function (req, res, next) {
  try {
    let post = await Post.findSingleById(req.params.id, req.visitorId);

    // Fetch profileUser details for the author of the post
    let profileUser = await User.findByUsername(post.author.username);
    if (!profileUser) {
      throw new Error("User not found");
    }

    // Check if the visitor is following the author
    let isFollowing = false;
    if (req.session.user) {
      isFollowing = await Follow.isVisitorFollowing(profileUser._id, req.visitorId);
    }

    // Determine if the profile being viewed is the visitor's profile
    let isVisitorProfile = req.session.user && req.session.user.username === profileUser.username;

      // req.post = post
      req.profileUserId = profileUser._id
      req.profileUserName = profileUser.username
      // req.profileAvatar = profileUser.avatar
      req.isFollowing = isFollowing
      req.isVisitorProfile = isVisitorProfile

      next()

  } catch (err) {
    console.error(err);
    res.render("404");
  }
};

exports.sharedPostsData = async function(req, res, next) {
  let isVisitorProfile = false
  let isFollowing = false
  let isSubscribed = false
  let isLiked = false
  if (req.session.user) {
    // isFollowing = await Follow.isVisitorFollowing(req.profileUserId, req.visitorId)
    isSubscribed = await Subscribe.isVisitorSubscribed(req.profileUserId, req.visitorId)
    isLiked = await Like.isVisitorLiked(req.profileUserId, req.visitorId)
    // isVisitorProfile = req.profileUserId.equals(req.visitorId)
  }
  req.isVisitorProfile = req.isVisitorProfile
  // req.isFollowing = req.isFollowing
  req.isSubscribed = isSubscribed
  req.isLiked = isLiked
  
  // retrieve like and liked
  let likesCountPromise = Like.countLikesById(req.profileUserId)
  let likedCountPromise = Like.countLikedById(req.profileUserId)
  let [likeCount, likedCount] = await Promise.all([likesCountPromise, likedCountPromise])
  
  req.likeCount = likeCount
  req.likedCount = likedCount
  
  next()
}


exports.home = async function (req, res) {
  if (req.session.user) {
    // Fetch the posts from the feed
    let posts = await Post.getFeed(req.session.user._id);

    // Add isLiked and likeCount to each post
    let postsWithLikeData = await Promise.all(
      posts.map(async (post) => {
        const isLiked = await Like.isVisitorLiked(post._id, req.session.user._id);
        const likeData = await Like.countLikesById(post._id);
        return {
          ...post,
          isLiked: isLiked,
          likeCount: likeData.likeCount,
        };
      })
    );

    res.render("home-dashboard", {
      title: `Home Dashboard`,
      posts: postsWithLikeData,
      isVisitorProfile: false, // Always false on home screen
    });
  } else {
    res.render("home-guest", { title: `Home Guest` });
  }
};

exports.ifUserExists = function(req, res, next) {
 User.findByUsername(req.params.username).then(function(userDocument) {
  req.profileUser = userDocument
  next()
 }).catch(function() {
  res.render("404", {title: `404 Page`})
 })
}

exports.ifUserExistsCheckByUserId = function(req, res, next) {
  User.findById(req.params.id).then(function(userDocument) {
   req.profileUser = userDocument
   next()
  }).catch(function() {
   res.render("404", {title: `404 Page`})
  })
 }

exports.profilePostsScreen = function(req, res) {
  //ask our post model for posts by certain author id
  Post.findByAuthorId(req.profileUser._id).then(function(posts) {
    res.render("profile", {
      title: `Posts of ${req.profileUser.username}`,
      currentPage: "posts",
      posts: posts,
      profileUserId: req.profileUser._id,
      profileUserName: req.profileUser.username,
      profileAvatar: req.profileUser.avatar,
      isFollowing: req.isFollowing,
      isVisitorProfile: req.isVisitorProfile,
      counts: {postCount: req.postCount, videoCount: req.videoCount, clipCount: req.clipCount, followerCount: req.followerCount, followingCount: req.followingCount}
    })
  }).catch(function() {
    res.render("404", {title: `404 Page`})
  })
}

exports.profileVideosScreen = function(req, res) {
  //ask our post model for posts by certain author id
  Video.findByAuthorId(req.profileUser._id).then(function(videos) {
    res.render("profile-videos", {
      title: `Videos of ${req.profileUser.username}`,
      currentPage: "videos",
      videos: videos,
      profileUserId: req.profileUser._id,
      profileUserName: req.profileUser.username,
      profileAvatar: req.profileUser.avatar,
      isSubscribed: req.isSubscribed,
      isVisitorProfile: req.isVisitorProfile,
      counts: { videoCount: req.videoCount, clipCount: req.clipCount, subscriberCount: req.subscriberCount, subscribedCount: req.subscribedCount}
    })
  }).catch(function() {
    res.render("404", {title: `404 Page`})
  })
}

exports.profileClipsScreen = function(req, res) {
  //ask our clip model to clips by certain author id
  Clip.findByAuthorId(req.profileUser._id).then(function(clips) {
    res.render("profile-clips", {
      title: `Clips of ${req.profileUser.username}`,
      currentPage: "clips",
      clips: clips,
      profileUserId: req.profileUser._id,
      profileUserName: req.profileUser.username,
      profileAvatar: req.profileUser.avatar,
      isSubscribed: req.isSubscribed,
      isVisitorProfile: req.isVisitorProfile,
      counts: { videoCount: req.videoCount, clipCount: req.clipCount, subscriberCount: req.subscriberCount, subscribedCount: req.subscribedCount}
    })
  }).catch(function() {
    res.render("404", {title: `404 Page`})
  })
}

exports.profileFollowersScreen = async function(req, res) {
  //ask our follow model for followers by certain author id
 try {
  let followers = await Follow.getFollowersById(req.profileUser._id)
  res.render("profile-followers", {
    title: `Followers of ${req.profileUser.username}`,
    currentPage: "followers",
    followers: followers,
    profileUserId: req.profileUser._id,
    profileUserName: req.profileUser.username,
    profileAvatar: req.profileUser.avatar,
    isFollowing: req.isFollowing,
    isVisitorProfile: req.isVisitorProfile,
    counts: {postCount: req.postCount, videoCount: req.videoCount, clipCount: req.clipCount, followerCount: req.followerCount, followingCount: req.followingCount}
  })
 } catch {
    res.render("404", {title: `404 Page`})
 }
}

exports.profileFollowingScreen = async function(req, res) {
  try {
    let following = await Follow.getFollowingById(req.profileUser._id)
    res.render("profile-following", {
      title: `Following of ${req.profileUser.username}`,
      currentPage: "following",
      following: following,
      profileUserId: req.profileUser._id,
      profileUserName: req.profileUser.username,
      profileAvatar: req.profileUser.avatar,
      isFollowing: req.isFollowing,
      isVisitorProfile: req.isVisitorProfile,
      counts: {postCount: req.postCount, videoCount: req.videoCount, clipCount: req.clipCount, followerCount: req.followerCount, followingCount: req.followingCount}
    })
  } catch {
    res.render("404", {title: `404 Page`})
  }
}


exports.profileSubscribersScreen = async function(req, res) {
  //ask our subscribe model for subscribers by certain author id
 try {
  let subscribers = await Subscribe.getSubscribersById(req.profileUser._id)
  res.render("profile-Subscribers", {
    title: `Subscribers of ${req.profileUser.username}`,
    currentPage: "Subscribers",
    subscribers: subscribers,
    profileUserId: req.profileUser._id,
    profileUserName: req.profileUser.username,
    profileAvatar: req.profileUser.avatar,
    isSubscribed: req.isSubscribed,
    isVisitorProfile: req.isVisitorProfile,
    counts: { videoCount: req.videoCount, clipCount: req.clipCount, subscriberCount: req.subscriberCount, subscribedCount: req.subscribedCount}
  })
 } catch {
    res.render("404", {title: `404 Page`})
 }
}

exports.profileSubscribedScreen = async function(req, res) {
  try {
    let subscribed = await Subscribe.getSubscribedById(req.profileUser._id)
    res.render("profile-subscribed", {
      title: `Subscribed of ${req.profileUser.username}`,
      currentPage: "subscribed",
      subscribed: subscribed,
      profileUserId: req.profileUser._id,
      profileUserName: req.profileUser.username,
      profileAvatar: req.profileUser.avatar,
      isSubscribed: req.isSubscribed,
      isVisitorProfile: req.isVisitorProfile,
      counts: { videoCount: req.videoCount, clipCount: req.clipCount, followerCount: req.followerCount, subscriberCount: req.subscriberCount, subscribedCount: req.subscribedCount }
    })
  } catch {
    res.render("404", {title: `404 Page`})
  }
}


exports.videosFromSubscribers = async function (req, res) {
  if (req.session.user) {
    // Fetch the posts from the feed
    let videos = await Video.getFeed(req.session.user._id);

    // Check if the logged-in user is subscribed the author of each video
    let videosWithSubscribeData = await Promise.all(
      videos.map(async (video) => {
        const isSubscribed = await Subscribe.isVisitorSubscribed(video.author._id, req.session.user._id);
        return {
          ...video,
          isSubscribed: isSubscribed, // Add the `isSubscribed` field to the post
        };
      })
    );

    res.render("videos-dashboard", {
      title: `Videos Dashboard`,
      videos: videosWithSubscribeData,
      isVisitorProfile: false, // Always false on home screen
    });
  } else {
    res.render("home-guest", {title: `Home Guest`});
  }
};


exports.clipsFromSubscribers = async function (req, res) {
  if (req.session.user) {
    // Fetch the clips from the feed
    let clips = await Clip.getFeed(req.session.user._id);

    // Check if the logged-in user is subscribed the author of each clip
    let clipsWithSubscribeData = await Promise.all(
      clips.map(async (clip) => {
        const isSubscribed = await Subscribe.isVisitorSubscribe(clip.author._id, req.session.user._id);
        return {
          ...clip,
          isSubscribed: isSubscribed, // Add the `isSubscribed` field to the clip
        };
      })
    );

    res.render("clips-dashboard", {
      title: `Clips Dashboard`,
      clips: clipsWithSubscribeData,
      isVisitorProfile: false, // Always false on home screen
    });
  } else {
    res.render("home-guest", {title: `Home Guest`});
  }
};


exports.chatMessagesScreen = async (req, res) => {
  const user = req.session.user; // Get logged-in user from session
  const targetUser = await User.findByUsername(req.params.username); // Retrieve target user from DB

  if (!targetUser) {
      return res.status(404).send("Target user not found.");
  }

  try {
      // Pass the user IDs, not usernames
      const messages = await Message.getMessagesBetweenUsers(user._id, targetUser._id); // Ensure to pass ObjectIDs
      console.log(messages);
      res.render('chat', {
        title: `Chat with ${targetUser.username}`,
        targetUser, messages, user
       }); // Render the chat page with necessary data
  } catch (error) {
      console.error("Error retrieving messages or user:", error);
      res.status(500).send("Failed to retrieve messages between the users. Please try again later.");
  }
};

