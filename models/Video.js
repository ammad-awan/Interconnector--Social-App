const videosCollection = require("../db").db().collection("videos");  // Changed from postsCollection to videosCollection 
const subscribersCollection = require("../db").db().collection("subscribers");
const usersCollection = require("../db").db().collection("users");
const ObjectID = require("mongodb").ObjectID;
const User = require("./User");
const sanitizeHTML = require("sanitize-html");

let Video = function(data, userid, mediaData = null, requestedVideoId) {
  this.data = data;
  this.errors = [];
  this.userid = userid;
  this.media = mediaData ? mediaData : null;
  this.requestedVideoId = requestedVideoId;
};

Video.prototype.cleanUp = function() {
  if (typeof this.data.title != "string") this.data.title = "";
  if (typeof this.data.body != "string") this.data.body = "";
  if (typeof this.data.tags === "string") {
    try {
      this.data.tags = JSON.parse(this.data.tags); // Parse JSON string to array
    } catch {
      this.data.tags = []; // Fallback to an empty array if parsing fails
    }
  } else if (!Array.isArray(this.data.tags)) {
    this.data.tags = [];
  }

  // Sanitize and set final data structure
  this.data = {
    title: sanitizeHTML(this.data.title.trim(), { allowedTags: [], allowedAttributes: {} }),
    body: sanitizeHTML(this.data.body.trim(), { allowedTags: [], allowedAttributes: {} }),
    tags: this.data.tags.map(tag => sanitizeHTML(tag.trim(), { allowedTags: [], allowedAttributes: {} })),
    media: null, // Media will be validated in a separate method
    createdDate: new Date(),
    author: ObjectID(this.userid),
  };

  // Process media if provided
  if (this.media) {
    this.data.media = {
      originalname: this.media.originalname,
      mimetype: this.media.mimetype,
      size: this.media.size,
      path: `uploads/${this.media.originalname}`,
    };
  }
};


Video.prototype.validate = function() {
  if (this.data.title == "") this.errors.push("You must provide a title.");
  if (this.data.body == "") this.errors.push("You must provide body content.");

  // Validate tags
  if (this.data.tags.length > 10) this.errors.push("You can add up to 10 tags only.");
  this.data.tags.forEach(tag => {
    if (tag.length < 3 || tag.length > 30) {
      this.errors.push(`Tag "${tag}" must be between 3 and 30 characters.`);
    }
    if (!/^#[a-zA-Z0-9]+$/.test(tag)) { // Validate with the correct pattern
      this.errors.push(`Tag "${tag}" contains invalid characters.`);
    }
  });

  // Media validation (Now handling video media only)
  if (this.data.media) {
    const allowedMimeTypes = ["video/mp4"]; // Only allowing MP4 videos
    if (!allowedMimeTypes.includes(this.data.media.mimetype)) {
      this.errors.push("Invalid media type. Only MP4 videos are allowed.");
    }
    const maxSize = 5 * 1024 * 1024 * 1024; // 5 GB for videos (max size updated)
    if (this.data.media.size > maxSize) {
      this.errors.push("Video file size should not exceed 5 GB.");
    }
  }
};


Video.prototype.create = function() {
  return new Promise((resolve, reject) => {
    this.cleanUp();
    this.validate();
    if (!this.errors.length) {
      videosCollection.insertOne(this.data) // Inserting into the videos collection
        .then(info => resolve(info.ops[0]._id))
        .catch(() => {
          this.errors.push("Sorry, try again later.");
          reject(this.errors);
        });
    } else {
      reject(this.errors);
    }
  });
};




// Update method adapted for video posts
Video.prototype.update = function() {
  return new Promise(async (resolve, reject) => {
    try {
      let video = await Video.findSingleById(this.requestedVideoId, this.userid);
      if (video.isVisitorOwner) {
        let status = await this.actuallyUpdate();
        resolve(status);
      } else {
        reject("User does not own this video");
      }
    } catch (error) {
      reject("Failed to update video.");
    }
  });
};

// Method to actually update a video (video post)
Video.prototype.actuallyUpdate = function() {
  return new Promise(async (resolve, reject) => {
    this.cleanUp();
    this.validate();
    if (!this.errors.length) {
      await videosCollection.findOneAndUpdate({ _id: new ObjectID(this.requestedVideoId) }, { $set: { title: this.data.title, body: this.data.body } });
      resolve("success");
    } else {
      reject("failure");
    }
  });
};

// Delete video post
Video.delete = function(videoIdToDelete, currentUserId) {
  return new Promise(async (resolve, reject) => {
    try {
      let video = await Video.findSingleById(videoIdToDelete, currentUserId);
      if (video.isVisitorOwner) {
        await videosCollection.deleteOne({ _id: new ObjectID(videoIdToDelete) });
        resolve();
      } else {
        reject("You are not authorized to delete this video.");
      }
    } catch (error) {
      reject("An error occurred: " + error);
    }
  });
};

Video.reusableVideoQuery = function(uniqueOperations, visitorId, finalOperations = []) {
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
        let videos = await videosCollection.aggregate(aggOperations).toArray();
  
        // Map posts and check ownership
        videos = videos.map(function(video) {
          video.isVisitorOwner = video.authorId.equals(visitorId);
          video.authorId = undefined
  
          video.author = {
            username: video.author.username,
            avatar: new User(video.author, true).avatar
          };
          return video;
        });
        resolve(videos);
      } catch (error) {
        reject("Failed to fetch videos");
      }
    });
  };

    
    // Get video posts by a specific author
    Video.findByAuthorId = function (authorId) {
      return Video.reusableVideoQuery([
        { $match: { author: new ObjectID(authorId) } },
        { $sort: { createdDate: -1 } },
      ]);
    };
    
    // Search for video posts based on a search term
    Video.search = function (searchTerm) {   
      return new Promise(async (resolve, reject) => {
        try {
          if (typeof searchTerm !== "string" || !searchTerm.trim()) {
            reject("Invalid search term.");
            return;
          }
    
          let videos = await Video.reusableVideoQuery(
            [
              { $match: { $text: { $search: searchTerm } } }
            ],
            undefined,
            [
              { $sort: { score: { $meta: "textScore" } } } // Sort by relevance
            ]
          );
    
          resolve(videos);
        } catch (error) {
          console.error("Error during video search:", error);
          reject("Error during video search.");
        }
      });
    };

    // index for videos 
    
 
    
    
    // Count the number of video posts by an author
    Video.countVideosByAuthor = function (id) {
      return new Promise(async (resolve, reject) => {
        try {
          let videoCount = await videosCollection.countDocuments({ author: new ObjectID(id) });
          resolve(videoCount);
        } catch (error) {
          reject("An error occurred while counting videos.");
        }
      });
    };
    
    // Get the feed of video posts from subscribed users
    Video.getFeed = async function (id) {
      let subscribedUsers = await subscribersCollection.find({ authorId: new ObjectID(id) }).toArray();
      subscribedUsers = subscribedUsers.map((subscribeDoc) => subscribeDoc.subscribedId);
    
      try {
        // Fetch videos along with subscribe data
        let videos = await Video.reusableVideoQuery(
          [
            { $match: { author: { $in: subscribedUsers } } },
            { $sort: { createdDate: -1 } },
          ],
          id
        );
    
        // Add `isSubscribed` to each video based on whether the user is subscribed the video's author
        videos = await Promise.all(
          videos.map(async (video) => {
            const isSubscribed = await subscribersCollection.findOne({
              authorId: id,
              subscribedId: video.author._id,
            });
            return {
              ...video,
              isSubscribed: !!isSubscribed, // Boolean value indicating if user is subscribed the author
            };
          })
        );
    
        return videos;
      } catch (error) {
        throw new Error("An error occurred while fetching the feed.");
      }
    };

    
    Video.findSingleById = async function (id) {
      console.log("findSingleById called with ID:", id);
    
      if (typeof id !== "string" || !ObjectID.isValid(id)) {
        console.log("Invalid ID");
        throw new Error("Invalid video ID");
      }
    
      const video = await videosCollection.findOne({ _id: new ObjectID(id) });
      console.log("Video fetched from DB:", video);
    
      if (!video) {
        console.log("Video not found");
        throw new Error("Video not found");
      }
    
      // Populate author details
      const author = await usersCollection.findOne({ _id: new ObjectID(video.author) });
      if (!author) {
        console.log("Author not found for video:", id);
        throw new Error("Author not found");
      }
    
      video.author = { username: author.username, avatar: new User(author, true).avatar };
    
      console.log("Final Video Object:", video);
      return video;
    };
    


    Video.getRelatedVideos = async function (videoId, tags = [], limit = 5) {
      if (!ObjectID.isValid(videoId)) {
        throw new Error("Invalid video ID");
      }
    
      try {
        const aggregationPipeline = [
          {
            $match: {
              $and: [
                { _id: { $ne: new ObjectID(videoId) } }, // Exclude the current video
                { tags: { $in: tags } } // Match by tags
              ]
            }
          },
          { $sort: { createdDate: -1 } }, // Sort by the most recent
          { $limit: limit },
          {
            $lookup: {
              from: "users",
              localField: "author",
              foreignField: "_id",
              as: "authorDocument"
            }
          },
          {
            $project: {
              title: 1,
              thumbnail: 1,
              views: 1,
              createdDate: 1,
              author: { $arrayElemAt: ["$authorDocument", 0] }
            }
          }
        ];
    
        const relatedVideos = await videosCollection.aggregate(aggregationPipeline).toArray();
    
        return relatedVideos.map((video) => ({
          _id: video._id,
          title: video.title || "Untitled Video",
          thumbnail: video.thumbnail !== "default-thumbnail.jpg" ? video.thumbnail : "/path/to/default-thumbnail.jpg",
          views: video.views || 0,
          createdDate: video.createdDate,
          author: {
            username: video.author?.username || "Unknown Author",
            avatar: video.author?.avatar || "/path/to/default-avatar.jpg" // Safe fallback
          }
        }));   
        
        
      } catch (error) {
        console.error("Error in getRelatedVideos:", error);
        throw error;
      }
    };

    module.exports = Video;
    