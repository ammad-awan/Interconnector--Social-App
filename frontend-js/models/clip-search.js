import axios from "axios";
import DOMPurify from "dompurify";

export default class ClipSearch {
    // 1- Select DOM elements, and keep track of any useful data
    constructor() {
        this.injectHTML();
        this.headerSearchIcon = document.querySelectorAll(".header-clip-search-icon"); // Handle multiple icons
        // this.mediaSearchIcon = document.querySelectorAll(".media-search-xmobile .header-search-icon"); // Handle mobile icons
        this.overlay = document.querySelector(".search-overlay");
        this.closeIcon = document.querySelector(".close-live-search");
        this.inputField = document.querySelector("#live-search-field");
        this.resultArea = document.querySelector(".live-search-results");
        this.circleLoader = document.querySelector(".circle-loader");
        this.typingWaitTimer;
        this.previousValue = "";
        this.events();
    }

    // 2- Events
    events() {
        this.inputField.addEventListener("keyup", () => this.keyPressHandler());
        this.closeIcon.addEventListener("click", () => this.closeOverlay());

        // Add event listener for multiple "Start Searching" buttons
        this.headerSearchIcon.forEach(icon => {
            icon.addEventListener("click", (e) => {
                e.preventDefault();
                this.openOverlay();
            });
        });

        // // Existing event listener for the search icon in mobile
        // this.mediaSearchIcon.forEach(icon => {
        //     icon.addEventListener("click", (e) => {
        //         e.preventDefault();
        //         this.openOverlay();
        //     });
        // });
    }

    // 3- Methods
    keyPressHandler() {
        let value = this.inputField.value;

        if(value == "") {
            clearTimeout(this.typingWaitTimer);
            this.hideLoaderIcon();
            this.hideResultsArea();
        }

        if(value != "" && value != this.previousValue) {
            clearTimeout(this.typingWaitTimer);
            this.showLoaderIcon();
            this.hideResultsArea();
            this.typingWaitTimer = setTimeout(() => this.sendRequest(), 750);
        }

        this.previousValue = value;
    }

    sendRequest() {
        axios.post("/searchClips", { searchTerm: this.inputField.value })
            .then((response) => {
                this.renderResultsHTML(response.data);
            })
            .catch(() => {
                alert("Request to server failed");
            });
    }

    renderResultsHTML(clips) {
        if(clips.length) {
            this.resultArea.innerHTML = DOMPurify.sanitize(`
                <div class="list-group shadow-sm">
                    <div class="list-group-item active">
                        <strong>Search Results</strong> (${clips.length > 1 ? `${clips.length} items found` : "1 item found"})
                    </div>
                    ${clips.map(clip => {
                        let clipDate = new Date(clip.createdDate);
                        return `<a href="/clip/${clip._id}" class="list-group-item list-group-item-action text-start">
                            <img class="avatar-tiny" src="${clip.author.avatar}"> <strong>${clip.title}</strong>
                            <span class="text-muted small">by <span class="text-dark">${clip.author.username}</span> on ${clipDate.getMonth() + 1}/${clipDate.getDate()}/${clipDate.getFullYear()}</span>
                        </a>`;
                    }).join("")}
                </div>`);
        } else {
            this.resultArea.innerHTML = `<p class="alert alert-danger text-center shadow-sm">Sorry, we could not find any results for that search.</p>`;
        }

        this.hideLoaderIcon();
        this.showResultsArea();
    }

    showLoaderIcon() {
        this.circleLoader.classList.add("circle-loader--visible");
    }

    hideLoaderIcon() {
        this.circleLoader.classList.remove("circle-loader--visible");
    }

    showResultsArea() {
        this.resultArea.classList.add("live-search-results--visible");
    }

    hideResultsArea() {
        this.resultArea.classList.remove("live-search-results--visible");
    }

    openOverlay() {
        this.overlay.classList.add("search-overlay--visible");
        setTimeout(() => this.inputField.focus(), 50);
    }

    closeOverlay() {
        this.overlay.classList.remove("search-overlay--visible");
        this.inputField.value = "";
        this.hideLoaderIcon();
        this.hideResultsArea();
    }

    injectHTML() {
        document.body.insertAdjacentHTML("beforeend", `
            <div class="search-overlay">
                <div class="search-overlay-top shadow-sm">
                    <div class="container container--narrow">
                        <label for="live-search-field" class="search-overlay-icon"><i class="fas fa-search"></i></label>
                        <input type="text" id="live-search-field" class="live-search-field" placeholder="What are you interested in?">
                        <span class="close-live-search"><i class="fas fa-times-circle"></i></span>
                    </div>
                </div>

                <div class="search-overlay-bottom">
                    <div class="container container--narrow py-3">
                        <div class="circle-loader"></div>
                        <div class="live-search-results"></div>
                    </div>
                </div>
            </div>`);
    }
}
