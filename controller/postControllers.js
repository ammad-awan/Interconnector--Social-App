const Post = require("../models/Post");
const User = require("../models/User");
const Follow = require("../models/Follow");

// Helper function to handle file upload
exports.handleFileUpload = (req, res, next) => {
  req.upload(req, res, (err) => {  // Using req.upload from app.js
    if (err) {
      console.error("File upload error:", err);
      req.flash("errors", "Failed to upload file. Please try again.");
      return req.session.save(() => res.redirect("/create-post"));
    }
    next();
  });
};

// Display create buttons screen
exports.viewCreateScreen = function(req, res) {
  res.render("create-buttons", {title: `Create Options`});
};

exports.viewCreateTextPostScreen= function(req, res) {
  res.render("create-text-post", {title: `Create Text Post`});
};

// Create text post
exports.create = function(req, res){
  let post = new Post(req.body, req.session.user._id)
   post.create().then((newId) => {
    // flash message if post successfully created also redirect to newly created post ID
    req.flash("success", "New Post is created successfully")
    req.session.save(()=> {
      res.redirect(`/post/${newId}`)
    })
   }).catch((errors) => {
     errors.forEach((error)=> {
      req.flash("errors", error)
      req.session.save(()=> {
        res.redirect("/create-post")
      })
     })
   })
}

// Display create post screen
exports.viewCreateMediaScreen = function(req, res) {
  res.render("create-post-media", {title: `Create Media Post`});
};

// Create post function
exports.createMediaPost = function(req, res) {
  let post = new Post(req.body, req.session.user._id, req.file);
  post.create().then((newId) => {
    req.flash("success", "New Post is created successfully");
    req.session.save(() => res.redirect(`/post/${newId}`));
  }).catch((errors) => {
    req.flash("errors", errors);
    req.session.save(() => res.redirect("/create-post-media"));
  });
};

// Other functions remain unchanged...

exports.viewSingle = async function (req, res) {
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

    res.render("single-post-screen", {
      title: post.title,
      post: post,
      profileUserName: profileUser.username,
      profileAvatar: profileUser.avatar,
      isFollowing: isFollowing,
      isVisitorProfile: isVisitorProfile,
    });
  } catch (err) {
    console.error(err);
    res.render("404");
  }
};


// View edit screen

exports.viewEditScreen = async function(req, res) {
  try {
    let post = await Post.findSingleById(req.params.id, req.visitorId);
    if (post.isVisitorOwner) {
      res.render("edit-post", { 
       title: `Edit Post`,
       post: post, 
       });
    } else {
      req.flash("errors", "You do not have the permission to perform that action");
      req.session.save(() => res.redirect("/"));
    }
  } catch {
    res.render("404");
  }
};

exports.edit = function(req, res) {
  let post = new Post(req.body, req.visitorId, null, req.params.id);
  post.update().then((status) => {
    if (status == "success") {
      req.flash("success", "Your post is updated successfully");
      req.session.save(() => res.redirect(`/post/${req.params.id}/edit`));
    } else {
      post.errors.forEach((error) => {
        req.flash("errors", error);
        req.session.save(() => res.redirect(`/post/${req.params.id}/edit`));
      });
    }
  }).catch(() => {
    req.flash("errors", "You do not have permission to perform that action");
    req.session.save(() => res.redirect("/"));
  });
};

exports.delete = function(req, res) {
  Post.delete(req.params.id, req.visitorId).then(() => {
    req.flash("success", "Post is successfully deleted");
    req.session.save(() => res.redirect(`/profile/${req.session.user.username}`));
  }).catch(() => {
    req.flash("errors", "You do not have permission to perform that action");
    req.session.save(() => res.redirect("/"));
  });
};

exports.search = function(req, res) {

  Post.search(req.body.searchTerm).then((posts)=> {
   res.json(posts)
  }).catch(()=> {
   res.json([])
  })
}
