import Search from "./models/Search"
import VideoSearch from "./models/video-search"
import ClipSearch from "./models/clip-search"
import Chat from "./models/chat"

// if (document.querySelector("#message-icon")) {
  
// }

new Chat()

if(document.querySelector(".header-search-icon")) {new Search()}

if(document.querySelector(".header-search-icon")) {new VideoSearch()}

if(document.querySelector(".header-clip-search-icon")) {new ClipSearch()}