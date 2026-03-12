const clipsCollection = require("../db").db().collection("clips");  // Changed from postsCollection to clipsCollection 
const subscribersCollection = require("../db").db().collection("subscribers");
const usersCollection = require("../db").db().collection("users");
const ObjectID = require("mongodb").ObjectID;
const User = require("./User");
const sanitizeHTML = require("sanitize-html");

let Clip = function(data, userid, mediaData = null, requestedClipId) {
  this.data = data;
  this.errors = [];
  this.userid = userid;
  this.media = mediaData ? mediaData : null;
  this.requestedClipId = requestedClipId;
};

Clip.prototype.cleanUp = function() {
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


Clip.prototype.validate = function() {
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
    const allowedMimeTypes = ["video/mp4"]; // Only allowing MP4 clips
    if (!allowedMimeTypes.includes(this.data.media.mimetype)) {
      this.errors.push("Invalid media type. Only MP4 clips are allowed.");
    }
    const maxSize = 5 * 1024 * 1024 * 1024; // 5 GB for clips (max size updated)
    if (this.data.media.size > maxSize) {
      this.errors.push("Video file size should not exceed 5 GB.");
    }
  }
};


Clip.prototype.create = function() {
  return new Promise((resolve, reject) => {
    this.cleanUp();
    this.validate();
    if (!this.errors.length) {
      clipsCollection.insertOne(this.data) // Inserting into the clips collection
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




// Update method adapted for clips
Clip.prototype.update = function() {
  return new Promise(async (resolve, reject) => {
    try {
      let clip = await Clip.findSingleById(this.requestedClipId, this.userid);
      if (clip.isVisitorOwner) {
        let status = await this.actuallyUpdate();
        resolve(status);
      } else {
        reject("User does not own this clip");
      }
    } catch (error) {
      reject("Failed to update clip.");
    }
  });
};

// Method to actually update a clip
Clip.prototype.actuallyUpdate = function() {
  return new Promise(async (resolve, reject) => {
    this.cleanUp();
    this.validate();
    if (!this.errors.length) {
      await clipsCollection.findOneAndUpdate({ _id: new ObjectID(this.requestedClipId) }, { $set: { title: this.data.title, body: this.data.body } });
      resolve("success");
    } else {
      reject("failure");
    }
  });
};

// Delete clip
Clip.delete = function(clipIdToDelete, currentUserId) {
  return new Promise(async (resolve, reject) => {
    try {
      let clip = await Clip.findSingleById(clipIdToDelete, currentUserId);
      if (clip.isVisitorOwner) {
        await clipsCollection.deleteOne({ _id: new ObjectID(clipIdToDelete) });
        resolve();
      } else {
        reject("You are not authorized to delete this clip.");
      }
    } catch (error) {
      reject("An error occurred: " + error);
    }
  });
};

Clip.reusableClipQuery = function(uniqueOperations, visitorId, finalOperations = []) {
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
        let clips = await clipsCollection.aggregate(aggOperations).toArray();
  
        // Map posts and check ownership
        clips = clips.map(function(clip) {
          clip.isVisitorOwner = clip.authorId.equals(visitorId);
          clip.authorId = undefined
  
          clip.author = {
            username: clip.author.username,
            avatar: new User(clip.author, true).avatar
          };
          return clip;
        });
        resolve(clips);
      } catch (error) {
        reject("Failed to fetch clips");
      }
    });
  };
    
    
    // Get clip by a specific author
    Clip.findByAuthorId = function (authorId) {
      return Clip.reusableClipQuery([
        { $match: { author: new ObjectID(authorId) } },
        { $sort: { createdDate: -1 } },
      ]);
    };
    
    // Search for Clip posts based on a search term
    Clip.search = function (searchTerm) {
      return new Promise(async (resolve, reject) => {
        if (typeof searchTerm == "string") {
          let clips = await Clip.reusableClipQuery([
            { $match: { $text: { $search: searchTerm } } },
          ], undefined, [{ $sort: { score: { $meta: "textScore" } } }]);
          resolve(clips);
        } else {
          reject("Invalid search term.");
        }
      });
    };
    
    // Count the number of clip by an author
    Clip.countClipsByAuthor = function (id) {
      return new Promise(async (resolve, reject) => {
        try {
          let clipCount = await clipsCollection.countDocuments({ author: new ObjectID(id) });
          resolve(clipCount);
        } catch (error) {
          reject("An error occurred while counting clips.");
        }
      });
    };
    
    // Get the feed of clip posts from subscribed users
    Clip.getFeed = async function (id) {
      let subscribedUsers = await subscribersCollection.find({ authorId: new ObjectID(id) }).toArray();
      subscribedUsers = subscribedUsers.map((subscribeDoc) => subscribeDoc.subscribedId);
    
      try {
        // Fetch clips along with subscribe data
        let clips = await Video.reusableClipQuery(
          [
            { $match: { author: { $in: subscribedUsers } } },
            { $sort: { createdDate: -1 } },
          ],
          id
        );
    
        // Add `isSubscribed` to each clip based on whether the user is subscribed the clip's author
        clips = await Promise.all(
          clips.map(async (clip) => {
            const isSubscribed = await subscribersCollection.findOne({
              authorId: id,
              subscribedId: clip.author._id,
            });
            return {
              ...clip,
              isSubscribed: !!isSubscribed, // Boolean value indicating if user is subscribed the author
            };
          })
        );
    
        return clips;
      } catch (error) {
        throw new Error("An error occurred while fetching the feed.");
      }
    };

    
    Clip.findSingleById = async function (id) {
      console.log("findSingleById called with ID:", id);
    
      if (typeof id !== "string" || !ObjectID.isValid(id)) {
        console.log("Invalid ID");
        throw new Error("Invalid video ID");
      }
    
      const clip = await clipsCollection.findOne({ _id: new ObjectID(id) });
      console.log("Clip fetched from DB:", clip);
    
      if (!clip) {
        console.log("Clip not found");
        throw new Error("Clip not found");
      }
    
      // Populate author details
      const author = await usersCollection.findOne({ _id: new ObjectID(clip.author) });
      if (!author) {
        console.log("Author not found for clip:", id);
        throw new Error("Author not found");
      }
    
      clip.author = { username: author.username, avatar: new User(author, true).avatar };
    
      console.log("Final Clip Object:", clip);
      return clip;
    };
    


    const md5 = require("md5");

Clip.getRelatedClips = async function (clipId, tags = [], limit = 5) {
  if (!ObjectID.isValid(clipId)) {
    throw new Error("Invalid clip ID");
  }

  try {
    const aggregationPipeline = [
      {
        $match: {
          $and: [
            { _id: { $ne: new ObjectID(clipId) } }, // Exclude the current clip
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
          "media.path": 1, // Fetch only the path from media
          views: 1,
          createdDate: 1,
          author: { $arrayElemAt: ["$authorDocument", 0] } // Extract the first author document
        }
      }
    ];

    const relatedClips = await clipsCollection.aggregate(aggregationPipeline).toArray();

    // Map and sanitize results, including Gravatar avatar generation
    return relatedClips.map(clip => ({
      _id: clip._id,
      title: clip.title || "Untitled Clip",
      clipMedia: clip.media?.path || "/path/to/default-video.mp4", // Use the `path` property
      views: clip.views || 0,
      createdDate: clip.createdDate || new Date(),
      author: {
        username: clip.author?.username || "Unknown Author",
        avatar: clip.author?.email
          ? `https://gravatar.com/avatar/${md5(clip.author.email)}?s=128`
          : "/path/to/default-avatar.png", // Generate avatar using Gravatar
      }
    }));
  } catch (error) {
    console.error("Error in getRelatedClips:", error);
    throw error;
  }
};

    
    

    module.exports = Clip;
    