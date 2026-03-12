const messagesCollection = require("../db").db().collection("messages");
const ObjectID = require("mongodb").ObjectID;

let Message = function (data) {
    this.data = data;
    this.errors = [];
};

Message.prototype.cleanup = function () {
    if (typeof this.data.sender !== "string") this.data.sender = "";
    if (typeof this.data.receiver !== "string") this.data.receiver = "";
    if (typeof this.data.text !== "string") this.data.text = "";

    this.data = {
        sender: ObjectID.isValid(this.data.sender) ? new ObjectID(this.data.sender) : null,
        receiver: ObjectID.isValid(this.data.receiver) ? new ObjectID(this.data.receiver) : null,
        text: this.data.text.trim(),
        time: new Date(),
    };
};

Message.prototype.validate = function () {
    return new Promise((resolve, reject) => {
        if (!this.data.sender) this.errors.push("A valid sender ID is required.");
        if (!this.data.receiver) this.errors.push("A valid receiver ID is required.");
        if (!this.data.text) this.errors.push("Message text cannot be empty.");
        if (this.errors.length) reject(this.errors);
        else resolve();
    });
};

Message.prototype.create = function () {
    return new Promise(async (resolve, reject) => {
        this.cleanup();
        try {
            await this.validate();
            const result = await messagesCollection.insertOne(this.data);
            resolve(result.ops[0]);
        } catch (e) {
            reject("Error saving the message.");
        }
    });
};

Message.getMessagesBetweenUsers = function (user1Id, user2Id) {
    return new Promise(async (resolve, reject) => {
        try {
            if (!ObjectID.isValid(user1Id) || !ObjectID.isValid(user2Id)) {
                return reject("Invalid user IDs provided.");
            }

            const user1ObjectId = new ObjectID(user1Id);
            const user2ObjectId = new ObjectID(user2Id);

            const messages = await messagesCollection
                .find({
                    $or: [
                        { sender: user1ObjectId, receiver: user2ObjectId },
                        { sender: user2ObjectId, receiver: user1ObjectId },
                    ],
                })
                .sort({ time: 1 })
                .toArray();

            resolve(messages);
        } catch (error) {
            console.error("Error in getMessagesBetweenUsers:", error);
            reject("Failed to retrieve messages between the users. Please try again later.");
        }
    });
};

Message.findById = function (id) {
    return new Promise(async (resolve, reject) => {
        if (!ObjectID.isValid(id)) {
            reject("Invalid message ID.");
            return;
        }

        try {
            const message = await messagesCollection.findOne({ _id: new ObjectID(id) });
            if (message) resolve(message);
            else reject("Message not found.");
        } catch {
            reject("Failed to retrieve the message.");
        }
    });
};

Message.delete = function (id) {
    return new Promise(async (resolve, reject) => {
        if (!ObjectID.isValid(id)) {
            reject("Invalid message ID.");
            return;
        }

        try {
            await messagesCollection.deleteOne({ _id: new ObjectID(id) });
            resolve("Message deleted successfully.");
        } catch {
            reject("Failed to delete the message. Please try again later.");
        }
    });
};

messagesCollection.createIndex({ sender: 1 });
messagesCollection.createIndex({ receiver: 1 });

module.exports = Message;