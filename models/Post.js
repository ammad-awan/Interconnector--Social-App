const postsCollection = require("../db").db().collection("posts");
const followsCollection = require("../db").db().collection("follows");
const ObjectID = require("mongodb").ObjectID;
const User = require("./User");
const sanitizeHTML = require("sanitize-html");

let Post = function(data, userid, mediaData = null, requestedPostId) {
  this.data = data;
  this.errors = [];
  this.userid = userid;
  this.media = mediaData ? mediaData : null;
  this.requestedPostId = requestedPostId;
};


Post.prototype.cleanUp = function() {
  if (typeof(this.data.title) != "string") this.data.title = "";
  if (typeof(this.data.body) != "string") this.data.body = "";

  // Sanitize and set final data structure
  this.data = {
    title: sanitizeHTML(this.data.title.trim(), { allowedTags: [], allowedAttributes: {} }),
    body: sanitizeHTML(this.data.body.trim(), { allowedTags: [], allowedAttributes: {} }),
    media: null, // Media will be validated in a separate method
    createdDate: new Date(),
    author: ObjectID(this.userid)
  };

  // Process media if provided
  if (this.media) {
    // Ensure the media path is relative to the 'uploads' folder in 'public'
    this.data.media = {
      originalname: this.media.originalname,
      mimetype: this.media.mimetype,
      size: this.media.size,
      path: `uploads/${this.media.originalname}` // Adjusting path format for correct reference
    };
  }
};

Post.prototype.validate = function() {
  if (this.data.title == "") this.errors.push("You must provide a title");
  if (this.data.body == "") this.errors.push("You must provide body content");

  // Media validation
  if (this.data.media) {
    const allowedMimeTypes = ["image/jpeg", "video/mp4"];
    if (!allowedMimeTypes.includes(this.data.media.mimetype)) {
      this.errors.push("Invalid media type. Only JPG images and MP4 videos are allowed.");
    }
    const maxSize = 10 * 1024 * 1024; // 10 MB
    if (this.data.media.size > maxSize) {
      this.errors.push("Media file size should not exceed 10 MB.");
    }
  }
};

Post.prototype.create = function() {
  return new Promise((resolve, reject) => {
    this.cleanUp();
    this.validate();
    if (!this.errors.length) {
      postsCollection.insertOne(this.data)
        .then((info) => resolve(info.ops[0]._id))
        .catch(() => {
          this.errors.push("Sorry, try again later.");
          reject(this.errors);
        });
    } else {
      reject(this.errors);
    }
  });
};


Post.prototype.update = function() {
  return new Promise(async (resolve, reject) => {
    try {
      // Find the post by ID and check if the visitor is the owner of the post
      let post = await Post.findSingleById(this.requestedPostId, this.userid);
      console.log("Visitor ID:", this.userid);
      console.log("Author ID:", post.authorId);
      console.log("Is Visitor Owner:", post.isVisitorOwner);

      if (post.isVisitorOwner) {
        let status = await this.actuallyUpdate();
        resolve(status);
      } else {
        reject("User does not own this post");
      }
    } catch (error) {
      console.error("Update error:", error);
      reject("Failed to update post.");
    }
  });
};


Post.prototype.actuallyUpdate = function() {
  return new Promise(async (resolve, reject)=> {
    this.cleanUp()
    this.validate()
    if(!this.errors.length) {
      await postsCollection.findOneAndUpdate({_id: new ObjectID(this.requestedPostId)}, {$set: {title: this.data.title, body: this.data.body}})
      resolve("success")
    } else {
      reject("failure")
    }
  })
}

Post.delete = function(postIdToDelete, currentUserId) {
  return new Promise(async (resolve, reject) => {
    try {
      let post = await Post.findSingleById(postIdToDelete, currentUserId);
      if (post.isVisitorOwner) {
        await postsCollection.deleteOne({ _id: new ObjectID(postIdToDelete) });
        resolve();
      } else {
        reject("You are not authorized to delete this post.");
      }
    } catch (error) {
      reject("An error occurred: " + error);
    }
  });
};

Post.reusablePostQuery = function(uniqueOperations, visitorId, finalOperations = []) {
  return new Promise(async function(resolve, reject) {
    let aggOperations = uniqueOperations.concat([
      { $lookup: { from: "users", localField: "author", foreignField: "_id", as: "authorDocument" } },
      { $project: {
          _id: 1,
          title: 1,
          body: 1,
          createdDate: 1,
          authorId: "$author",
          media: 1,
          author: { $arrayElemAt: ["$authorDocument", 0] }
        }
      }
    ]).concat(finalOperations);

    try {
      let posts = await postsCollection.aggregate(aggOperations).toArray();

      // Map posts and check ownership
      posts = posts.map(function(post) {
        post.isVisitorOwner = post.authorId.equals(visitorId);
        post.authorId = undefined

        post.author = {
          _id: post.author._id,
          username: post.author.username,
          avatar: new User(post.author, true).avatar
        };
        return post;
      });
      resolve(posts);
    } catch (error) {
      reject("Failed to fetch posts");
    }
  });
};

Post.findSingleById = function(id, visitorId) {
  return new Promise(async function(resolve, reject) {
    if (typeof(id) != "string" || !ObjectID.isValid(id)) {
      reject("Invalid post ID");
      return;
    }
    try {
      let posts = await Post.reusablePostQuery([
        { $match: { _id: new ObjectID(id) } }
      ], visitorId);

      if (posts.length) {
        resolve(posts[0]);
      } else {
        reject("Post not found");
      }
    } catch (error) {
      reject("An error occurred while fetching the post.");
    }
  });
};

Post.findByAuthorId = function(authorId) {
  return Post.reusablePostQuery([
    { $match: { author: new ObjectID(authorId) } },
    { $sort: { createdDate: -1 } }
  ]);
};

Post.search = function(searchTerm) {
  return new Promise(async(resolve, reject)=> {
if(typeof(searchTerm) == "string") {
 let posts = await Post.reusablePostQuery([
   {$match: {$text: {$search: searchTerm}}}
 ], undefined, [{$sort: {score: {$meta: "textScore"}}}])
 resolve(posts)
 }else{
   reject()
 }
 })
}

Post.countPostsByAuthor = function(id) {
 return new Promise(async(resolve, reject)=> {
  let postCount = await postsCollection.countDocuments({author: id})
  resolve(postCount)
 })
}

Post.getFeed = async function (id) {
  let followedUsers = await followsCollection.find({ authorId: new ObjectID(id) }).toArray();
  followedUsers = followedUsers.map((followDoc) => followDoc.followedId);

  // Fetch posts along with follow data
  let posts = await Post.reusablePostQuery(
    [
      { $match: { author: { $in: followedUsers } } },
      { $sort: { createdDate: -1 } },
    ],
    id
  );

  // Add `isFollowing` to each post based on whether the user is following the post's author
  posts = await Promise.all(
    posts.map(async (post) => {
      const isFollowing = await followsCollection.findOne({
        authorId: id,
        followedId: post.author._id,
      });
      return {
        ...post,
        isFollowing: !!isFollowing, // Boolean value indicating if user is following the author
      };
    })
  );

  return posts;
};





module.exports = Post;
