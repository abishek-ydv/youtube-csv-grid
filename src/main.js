import './style.css'
import Papa from 'papaparse';

const app = document.querySelector('#app');

// State for YouTube API
let youtubeAccessToken = null;
const getStoredClientId = () => localStorage.getItem('yt_client_id') || '';
const setStoredClientId = (id) => localStorage.setItem('yt_client_id', id);

// Vite glob import for raw CSV files
const csvFiles = import.meta.glob('../csv/*.csv', { query: '?raw', import: 'default' });

async function createPlaylistOnYouTube(title, videoIds, buttonElement) {
  try {
    buttonElement.textContent = 'Creating...';
    buttonElement.disabled = true;

    // 1. Create Playlist
    const createRes = await fetch('https://www.googleapis.com/youtube/v3/playlists?part=snippet,status', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${youtubeAccessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        snippet: { title: title, description: 'Created via YouTube CSV Grid' },
        status: { privacyStatus: 'private' }
      })
    });

    if (!createRes.ok) {
      const err = await createRes.json();
      throw new Error(err.error?.message || 'Failed to create playlist');
    }

    const playlistData = await createRes.json();
    const playlistId = playlistData.id;

    // 2. Add videos sequentially to avoid quota/rate limit errors
    let addedCount = 0;
    for (const videoId of videoIds) {
      buttonElement.textContent = `Adding ${addedCount + 1}/${videoIds.length}...`;
      const addRes = await fetch('https://www.googleapis.com/youtube/v3/playlistItems?part=snippet', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${youtubeAccessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          snippet: {
            playlistId: playlistId,
            resourceId: {
              kind: 'youtube#video',
              videoId: videoId
            }
          }
        })
      });
      if (addRes.ok) addedCount++;
    }

    buttonElement.textContent = 'Playlist Saved!';
    buttonElement.style.backgroundColor = '#10b981'; // green
    setTimeout(() => {
      buttonElement.textContent = 'Save to Account';
      buttonElement.style.backgroundColor = '';
      buttonElement.disabled = false;
    }, 3000);

    window.open(`https://www.youtube.com/playlist?list=${playlistId}`, '_blank');
  } catch (error) {
    alert(`Error: ${error.message}`);
    buttonElement.textContent = 'Save to Account';
    buttonElement.disabled = false;
  }
}

async function fetchMyPlaylists(pageToken = '') {
  let url = `https://www.googleapis.com/youtube/v3/playlists?part=snippet,contentDetails&mine=true&maxResults=50`;
  if (pageToken) url += `&pageToken=${pageToken}`;
  
  const response = await fetch(url, {
    headers: { 'Authorization': `Bearer ${youtubeAccessToken}` }
  });
  if (!response.ok) throw new Error('Failed to fetch playlists');
  return await response.json();
}

async function deletePlaylist(playlistId) {
  const response = await fetch(`https://www.googleapis.com/youtube/v3/playlists?id=${playlistId}`, {
    method: 'DELETE',
    headers: { 'Authorization': `Bearer ${youtubeAccessToken}` }
  });
  if (!response.ok && response.status !== 204) {
    throw new Error('Failed to delete playlist ' + playlistId);
  }
}

function openPlaylistManager() {
  const clientId = getStoredClientId();
  if (!clientId) {
    alert('Please enter and save your Google Client ID first.');
    return;
  }

  if (!youtubeAccessToken) {
    const client = google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: 'https://www.googleapis.com/auth/youtube.force-ssl',
      callback: (response) => {
        if (response.access_token) {
          youtubeAccessToken = response.access_token;
          renderPlaylistModal();
        }
      },
    });
    client.requestAccessToken();
  } else {
    renderPlaylistModal();
  }
}

async function renderPlaylistModal() {
  // Check if modal already exists
  let overlay = document.getElementById('playlist-manager-modal');
  if (overlay) overlay.remove();

  overlay = document.createElement('div');
  overlay.id = 'playlist-manager-modal';
  overlay.className = 'modal-overlay active';
  overlay.innerHTML = `
    <div class="modal-content">
      <div class="modal-header">
        <h2>Manage My Playlists</h2>
        <button class="close-modal-btn">&times;</button>
      </div>
      <div class="modal-body" id="modal-body-content">
        <p>Loading playlists...</p>
      </div>
      <div class="modal-footer">
        <button class="select-all-btn" id="select-all-btn" style="display: none;">Select All</button>
        <button class="delete-btn" id="delete-selected-btn" disabled>Delete Selected</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  const closeBtn = overlay.querySelector('.close-modal-btn');
  closeBtn.onclick = () => overlay.remove();

  try {
    let allPlaylists = [];
    let nextPageToken = '';
    do {
      const data = await fetchMyPlaylists(nextPageToken);
      if (data.items) {
        allPlaylists = allPlaylists.concat(data.items);
      }
      nextPageToken = data.nextPageToken;
    } while (nextPageToken);

    const modalBody = overlay.querySelector('#modal-body-content');
    const deleteBtn = overlay.querySelector('#delete-selected-btn');
    const selectAllBtn = overlay.querySelector('#select-all-btn');

    if (allPlaylists.length === 0) {
      modalBody.innerHTML = '<p>You have no playlists.</p>';
      return;
    }

    modalBody.innerHTML = '<div class="playlist-list"></div>';
    const listContainer = modalBody.querySelector('.playlist-list');

    allPlaylists.forEach(pl => {
      const item = document.createElement('label');
      item.className = 'playlist-item';
      
      const itemCount = pl.contentDetails?.itemCount || 0;
      
      item.innerHTML = `
        <input type="checkbox" class="playlist-checkbox" value="${pl.id}" />
        <div class="playlist-info">
          <span class="playlist-title">${pl.snippet.title}</span>
          <span class="playlist-meta">${itemCount} video${itemCount !== 1 ? 's' : ''} • Created ${new Date(pl.snippet.publishedAt).toLocaleDateString()}</span>
        </div>
      `;
      listContainer.appendChild(item);
    });

    const checkboxes = listContainer.querySelectorAll('.playlist-checkbox');
    const updateDeleteBtnState = () => {
      const checkedCount = Array.from(checkboxes).filter(cb => cb.checked).length;
      deleteBtn.textContent = checkedCount > 0 ? `Delete Selected (${checkedCount})` : 'Delete Selected';
      deleteBtn.disabled = checkedCount === 0;
    };

    checkboxes.forEach(cb => cb.addEventListener('change', updateDeleteBtnState));

    selectAllBtn.style.display = 'block';
    selectAllBtn.onclick = () => {
      const allChecked = Array.from(checkboxes).every(cb => cb.checked);
      checkboxes.forEach(cb => cb.checked = !allChecked);
      selectAllBtn.textContent = allChecked ? 'Select All' : 'Deselect All';
      updateDeleteBtnState();
    };

    deleteBtn.onclick = async () => {
      const selectedIds = Array.from(checkboxes).filter(cb => cb.checked).map(cb => cb.value);
      if (selectedIds.length === 0) return;

      if (!confirm(`Are you sure you want to PERMANENTLY delete ${selectedIds.length} playlist(s)? This cannot be undone.`)) {
        return;
      }

      deleteBtn.disabled = true;
      let deletedCount = 0;
      for (const id of selectedIds) {
        deleteBtn.textContent = `Deleting ${deletedCount + 1}/${selectedIds.length}...`;
        try {
          await deletePlaylist(id);
          deletedCount++;
        } catch (e) {
          console.error(e);
        }
      }

      alert(`Successfully deleted ${deletedCount} playlist(s).`);
      renderPlaylistModal(); // Refresh the list
    };

  } catch (error) {
    overlay.querySelector('#modal-body-content').innerHTML = `<p style="color: red;">Error fetching playlists: ${error.message}</p>`;
  }
}

async function loadCSVFiles() {
  const container = document.createElement('div');
  container.className = 'container';

  app.innerHTML = `
    <header>
      <h1>YouTube Video Grid</h1>
      <p>Loaded from CSV files in the project</p>
      
      <div class="api-settings">
        <p class="api-hint">To save playlists directly to your account, enter your Google OAuth Client ID:</p>
        <div class="api-input-group">
          <input type="text" id="client-id-input" placeholder="Enter Google Client ID" value="${getStoredClientId()}" />
          <button id="save-client-id-btn">Save ID</button>
        </div>
        <p class="api-help"><a href="https://console.cloud.google.com/" target="_blank">Get a Client ID from Google Cloud Console</a> (Requires YouTube Data API v3)</p>
        <button id="manage-playlists-btn" class="manage-playlists-btn">Manage My Playlists</button>
      </div>
    </header>
  `;

  // Attach listener after rendering
  setTimeout(() => {
    document.getElementById('save-client-id-btn').onclick = () => {
      const val = document.getElementById('client-id-input').value.trim();
      setStoredClientId(val);
      alert('Client ID saved securely in your browser!');
    };
    
    document.getElementById('manage-playlists-btn').onclick = openPlaylistManager;
  }, 0);

  if (Object.keys(csvFiles).length === 0) {
    app.innerHTML += `<div class="empty-state">No CSV files found in the /csv folder. Please add some and refresh.</div>`;
    return;
  }

  for (const path in csvFiles) {
    const fileName = path.split('/').pop().replace('.csv', '');
    const getCsvContent = csvFiles[path];
    const rawContent = await getCsvContent();

    const parsed = Papa.parse(rawContent, {
      header: true,
      skipEmptyLines: true,
    });

    const videos = parsed.data.filter(row => row['Video ID'] || row['VideoID'] || row['video id']);
    
    if (videos.length > 0) {
      const section = createSection(fileName, videos);
      container.appendChild(section);
    }
  }

  app.appendChild(container);
}

function createSection(name, videos) {
  const section = document.createElement('section');
  section.className = 'csv-section';

  const header = document.createElement('div');
  header.className = 'section-header';
  
  const title = document.createElement('h2');
  title.textContent = name;

  const buttonGroup = document.createElement('div');
  buttonGroup.className = 'button-group';

  const openAllBtn = document.createElement('button');
  openAllBtn.className = 'open-all-btn';
  openAllBtn.textContent = 'Open All Links';
  openAllBtn.onclick = () => {
    let blocked = false;
    let openedCount = 0;
    
    for (let i = 0; i < videos.length; i++) {
      if (blocked) break;
      
      const video = videos[i];
      const videoId = video['Video ID'] || video['VideoID'] || video['video id'];
      
      if (videoId) {
        const newWindow = window.open(`https://www.youtube.com/watch?v=${videoId}`, '_blank');
        
        // If window.open returns null, it means the browser blocked the pop-up
        if (!newWindow || newWindow.closed || typeof newWindow.closed === 'undefined') {
          blocked = true;
          alert(`Pop-up blocker prevented opening all tabs! \n\nPlease look at the right side of your browser's URL address bar, click the 'Pop-up blocked' icon, and select "Always allow pop-ups and redirects from localhost". \n\nThen try clicking the button again.`);
        } else {
          openedCount++;
        }
      }
    }
  };

  const createPlaylistBtn = document.createElement('button');
  createPlaylistBtn.className = 'create-playlist-btn';
  createPlaylistBtn.textContent = 'Create Playlist (Temp)';
  createPlaylistBtn.title = 'Creates a temporary YouTube playlist via URL';

  const saveToAccountBtn = document.createElement('button');
  saveToAccountBtn.className = 'save-account-btn';
  saveToAccountBtn.textContent = 'Save to Account';
  saveToAccountBtn.title = 'Creates a permanent playlist in your YouTube account using the API';
  saveToAccountBtn.onclick = () => {
    const videoIds = videos
      .map(video => video['Video ID'] || video['VideoID'] || video['video id'])
      .filter(id => id);

    if (videoIds.length === 0) return;

    const clientId = getStoredClientId();
    if (!clientId) {
      alert('Please enter and save your Google Client ID at the top of the page first.');
      return;
    }

    if (!youtubeAccessToken) {
      const client = google.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: 'https://www.googleapis.com/auth/youtube.force-ssl',
        callback: (response) => {
          if (response.access_token) {
            youtubeAccessToken = response.access_token;
            createPlaylistOnYouTube(name, videoIds, saveToAccountBtn);
          }
        },
      });
      client.requestAccessToken();
    } else {
      createPlaylistOnYouTube(name, videoIds, saveToAccountBtn);
    }
  };

  createPlaylistBtn.onclick = () => {
    const videoIds = videos
      .map(video => video['Video ID'] || video['VideoID'] || video['video id'])
      .filter(id => id);
    
    if (videoIds.length > 0) {
      if (videoIds.length > 50) {
        alert("YouTube limits this method to 50 videos at a time. Only the first 50 will be added.");
      }
      const idsParam = videoIds.slice(0, 50).join(',');
      window.open(`http://www.youtube.com/watch_videos?video_ids=${idsParam}`, '_blank');
    }
  };

  buttonGroup.appendChild(saveToAccountBtn);
  buttonGroup.appendChild(createPlaylistBtn);
  buttonGroup.appendChild(openAllBtn);

  header.appendChild(title);
  header.appendChild(buttonGroup);
  section.appendChild(header);

  const grid = document.createElement('div');
  grid.className = 'video-grid';

  videos.forEach(video => {
    const videoId = video['Video ID'] || video['VideoID'] || video['video id'];
    if (!videoId) return;

    const url = `https://www.youtube.com/watch?v=${videoId}`;
    const card = document.createElement('div');
    card.className = 'video-card';

    // We can use YouTube thumbnail
    const thumbnailUrl = `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
    
    // Fallback to title from CSV or use Video ID
    const titleText = video['Title'] || video['title'] || video['Name'] || video['name'] || `Video ID: ${videoId}`;

    card.innerHTML = `
      <div class="thumbnail-wrapper">
        <img src="${thumbnailUrl}" alt="Thumbnail for ${videoId}" class="thumbnail" onerror="this.src='https://via.placeholder.com/320x180?text=No+Thumbnail'" />
        <div class="play-overlay">
          <svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
        </div>
      </div>
      <div class="video-info">
        <h3 class="video-title" title="${titleText}">${titleText}</h3>
        <p class="video-id">ID: ${videoId}</p>
        <a href="${url}" target="_blank" class="open-link-btn">Open Video</a>
      </div>
    `;

    // Make the entire card click to open if desired, but here we just leave the link.
    // Or clicking the thumbnail opens the video:
    const thumbWrapper = card.querySelector('.thumbnail-wrapper');
    thumbWrapper.onclick = () => {
      window.open(url, '_blank');
    };

    grid.appendChild(card);
  });

  section.appendChild(grid);
  return section;
}

loadCSVFiles();
