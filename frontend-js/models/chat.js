import DOMPurify from "dompurify";

export default class Chat {
  constructor(receiverId) {
    this.receiverId = receiverId; // Pass the receiver's ID
    this.messageInput = document.querySelector("#messageInput");
    this.chatLog = document.querySelector("#chat");
    this.chatForm = document.querySelector("#chatForm");
    this.initSocket();
    this.loadMessages();
  }

  initSocket() {
    this.socket = io();
    this.socket.emit('joinRoom', { userId: this.receiverId });

    this.socket.on('chatMessageFromServer', (data) => {
      console.log("Received message:", data);  // Debugging log
      this.displayMessage(data, 'friend');
    });
    
  }

  loadMessages() {
    fetch(`/messages/${this.receiverId}`)
      .then((res) => res.json())
      .then((data) => {
        if (data.success) {
          data.messages.forEach((msg) => {
            const type = msg.sender === this.receiverId ? 'friend' : 'my';
            this.displayMessage(msg, type);
          });
        }
      });
  }

  sendMessageToServer() {
    const messageText = this.messageInput.value.trim();
    if (!messageText) return;
  
    const message = {
      receiverId: this.receiverId,
      text: messageText,
    };
  
    // Emit to server
    this.socket.emit('chatMessageFromBrowser', message);
  
    // Display locally
    this.displayMessage(message, 'my');
    this.messageInput.value = '';
    this.messageInput.focus();
  }
  

  displayMessage(message, type) {
    this.chatLog.insertAdjacentHTML(
      'beforeend',
      DOMPurify.sanitize(`
        <div class="message ${type === 'my' ? 'my-message' : 'friend-message'}">
          <p>${message.text} <br> <span>${new Date(message.time).toLocaleString()}</span></p>
        </div>
      `)
    );
    this.chatLog.scrollTop = this.chatLog.scrollHeight;
  }
}
