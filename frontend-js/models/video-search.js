import axios from "axios";
import DOMPurify from "dompurify";

export default class VideoSearch {
    // 1- Select DOM elements, and keep track of any useful data
    constructor() {
        this.injectHTML();
        this.headerSearchIcon = document.querySelectorAll(".header-search-icon"); // Handle multiple icons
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
        // this.headerSearchIcon.forEach(icon => {
        //     icon.addEventListener("click", (e) => {
        //         e.preventDefault();
        //         this.openOverlay();
        //     });
        // });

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
        axios.post("/searchVideos", { searchTerm: this.inputField.value })
            .then((response) => {
                this.renderResultsHTML(response.data);
            })
            .catch(() => {
                alert("Request to server failed");
            });
    }

    renderResultsHTML(videos) {
        if (videos.length) {
            this.resultArea.innerHTML = DOMPurify.sanitize(`
                <div class="video-results shadow-sm">
                    <div class="results-header bg-primary text-white p-2 rounded-top">
                        <strong>Search Results</strong> (${videos.length > 1 ? `${videos.length} items found` : "1 item found"})
                    </div>
                    <div class="results-list">
                        ${videos.map(video => {
                            let videoDate = new Date(video.createdDate);
                            return `
                            <div class="video-card d-flex align-items-start mb-3 p-2 shadow-sm rounded">
                                <div class="video-thumbnail me-3">
                                    <a href="/video/${video._id}">
                                        <img src="${video.thumbnail || 'default-thumbnail.jpg'}" alt="${video.title}" class="rounded">
                                    </a>
                                </div>
                                <div class="video-details">
                                    <h5 class="video-title">
                                        <a href="/video/${video._id}" class="text-dark">${video.title}</a>
                                    </h5>
                                    <p class="video-metadata text-muted small">
                                        by <span class="text-dark">${video.author.username}</span> 
                                        on ${videoDate.getMonth() + 1}/${videoDate.getDate()}/${videoDate.getFullYear()}
                                    </p>
                                </div>
                            </div>`;
                        }).join("")}
                    </div>
                </div>
            `);
        } else {
            this.resultArea.innerHTML = `
                <p class="alert alert-danger text-center shadow-sm">
                    Sorry, we could not find any results for that search.
                </p>`;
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
                        <label for="live-search-field" class="search-overlay-icon">
                            <i class="fas fa-search"></i>
                        </label>
                        <input type="text" id="live-search-field" class="live-search-field" placeholder="What are you interested in?">
                    </div>
                </div>
    
                <div class="search-overlay-bottom">
                    <div class="container container--narrow py-3">
                        <div class="circle-loader"></div>
                        <div class="live-search-results">
                            <!-- Video results will be dynamically injected here -->
                        </div>
                    </div>
                </div>
            </div>
        `);
    }

    

    
}

function renderVideoResults(videos) {
    const resultsContainer = document.querySelector(".live-search-results");
    if (!videos.length) {
        resultsContainer.innerHTML = `<p class="text-center">No videos found. Try a different search.</p>`;
        return;
    }

    resultsContainer.innerHTML = videos.map(video => `
        <div class="video-card shadow-sm mb-3">
            <div class="video-thumbnail">
                <a href="/video/${video.id}">
                    <img src="${video.thumbnail}" alt="${video.title}" class="img-fluid rounded">
                </a>
            </div>
            <div class="video-details mt-2">
                <h5 class="video-title">
                    <a href="/video/${video.id}" class="text-dark">${video.title}</a>
                </h5>
                <p class="video-duration text-muted">Duration: ${video.duration}</p>
            </div>
        </div>
    `).join("");
}



