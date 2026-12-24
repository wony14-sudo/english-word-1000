const STORAGE_KEYS = {
  COMPLETED_DAYS: 'ew_completed_days',
  BOOKMARKS: 'ew_bookmarks',
  LAST_DAY: 'ew_last_day'
};

let allWords = [];
let currentList = [];
let currentIndex = 0;
let currentMode = 'day'; // 'day' | 'review'
let currentDay = 1;
let speechRate = 1.0;

// 로컬 저장소 유틸
function getSavedSet(key) {
  try {
    return new Set(JSON.parse(localStorage.getItem(key) || '[]'));
  } catch {
    return new Set();
  }
}

function saveSet(key, set) {
  localStorage.setItem(key, JSON.stringify([...set]));
}

// DOM 요소
const homeScreen = document.getElementById('home-screen');
const studyScreen = document.getElementById('study-screen');
const dayGrid = document.getElementById('day-grid');
const streakBadge = document.getElementById('streak-badge');
const todayLabel = document.getElementById('today-label');
const reviewCount = document.getElementById('review-count');

const studyTitle = document.getElementById('study-title');
const progressText = document.getElementById('progress-text');
const progressBarFill = document.getElementById('progress-bar-fill');
const btnBookmark = document.getElementById('btn-bookmark');

const wordCard = document.getElementById('word-card');
const cardTapArea = document.getElementById('card-tap-area');
const wordEmoji = document.getElementById('word-emoji');
const wordText = document.getElementById('word-text');
const wordPhonetic = document.getElementById('word-phonetic');
const meaningBox = document.getElementById('meaning-box');
const wordMeaning = document.getElementById('word-meaning');
const wordExample = document.getElementById('word-example');
const wordExampleMeaning = document.getElementById('word-example-meaning');

const btnSpeak = document.getElementById('btn-speak');
const btnSpeed = document.getElementById('btn-speed');
const completeModal = document.getElementById('complete-modal');
const modalTitle = document.getElementById('modal-title');
const modalDesc = document.getElementById('modal-desc');

// 초기화
async function init() {
  try {
    const res = await fetch('words.json');
    allWords = await res.json();
  } catch (e) {
    alert('words.json 파일을 불러오지 못했습니다. 로컬 서버로 실행해 주세요.');
    return;
  }

  renderHome();
  bindEvents();

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}

// 홈 화면 렌더링
function renderHome() {
  const completedDays = getSavedSet(STORAGE_KEYS.COMPLETED_DAYS);
  const bookmarks = getSavedSet(STORAGE_KEYS.BOOKMARKS);

  streakBadge.textContent = `🔥 ${completedDays.size}일 완료`;
  reviewCount.textContent = `${bookmarks.size}단어 저장됨`;

  const availableDays = new Set(allWords.map(w => w.day));
  let nextDay = 1;
  while (completedDays.has(nextDay) && nextDay < 50) nextDay++;
  todayLabel.textContent = `Day ${nextDay} 학습하기`;

  dayGrid.innerHTML = '';
  for (let d = 1; d <= 50; d++) {
    const btn = document.createElement('button');
    const isCompleted = completedDays.has(d);
    const hasWords = availableDays.has(d);

    btn.className = 'day-btn';
    if (isCompleted) btn.classList.add('completed');
    if (!hasWords) btn.classList.add('locked');

    btn.innerHTML = `<span>Day ${d}</span><span class="stamp">${
      isCompleted ? '⭐ 완료' : hasWords ? '20단어' : '준비중'
    }</span>`;

    btn.addEventListener('click', () => {
      if (!hasWords) {
        alert(`Day ${d} 단어 데이터를 words.json에 추가하면 바로 학습할 수 있어요!`);
        return;
      }
      startDayStudy(d);
    });

    dayGrid.appendChild(btn);
  }
}

// 학습 시작
function startDayStudy(day) {
  currentMode = 'day';
  currentDay = day;
  currentList = allWords.filter(w => w.day === day);
  currentIndex = 0;
  localStorage.setItem(STORAGE_KEYS.LAST_DAY, String(day));
  showStudyScreen();
}

function startReviewStudy() {
  const bookmarks = getSavedSet(STORAGE_KEYS.BOOKMARKS);
  const reviewWords = allWords.filter(w => bookmarks.has(w.id));
  if (reviewWords.length === 0) {
    alert('아직 별표로 저장한 단어가 없어요! 카드 상단의 ☆ 버튼을 눌러 저장해 보세요.');
    return;
  }
  currentMode = 'review';
  currentList = reviewWords;
  currentIndex = 0;
  showStudyScreen();
}

function showStudyScreen() {
  homeScreen.classList.remove('active');
  studyScreen.classList.add('active');
  renderCard();
}

function showHomeScreen() {
  studyScreen.classList.remove('active');
  homeScreen.classList.add('active');
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  renderHome();
}

// 현재 단어 카드 렌더링
function renderCard() {
  const item = currentList[currentIndex];
  if (!item) return;

  studyTitle.textContent = currentMode === 'day' ? `Day ${currentDay}` : '복습하기';
  progressText.textContent = `${currentIndex + 1} / ${currentList.length}`;
  progressBarFill.style.width = `${((currentIndex + 1) / currentList.length) * 100}%`;

  wordEmoji.textContent = item.emoji || '📘';
  wordText.textContent = item.word;
  wordPhonetic.textContent = item.phonetic || '';
  wordMeaning.textContent = item.meaning;
  wordExample.textContent = item.example || '';
  wordExampleMeaning.textContent = item.example_meaning || '';

  // 기본 상태: 한글 뜻 숨김
  meaningBox.classList.add('hidden');

  const bookmarks = getSavedSet(STORAGE_KEYS.BOOKMARKS);
  const isStarred = bookmarks.has(item.id);
  btnBookmark.textContent = isStarred ? '★' : '☆';
  btnBookmark.classList.toggle('active', isStarred);
}

// 카드 이동 (애니메이션 포함)
function goCard(direction) {
  if (direction === 'next') {
    if (currentIndex < currentList.length - 1) {
      wordCard.classList.add('slide-left');
      setTimeout(() => {
        currentIndex++;
        renderCard();
        wordCard.classList.remove('slide-left');
      }, 140);
    } else {
      handleFinish();
    }
  } else if (direction === 'prev' && currentIndex > 0) {
    wordCard.classList.add('slide-right');
    setTimeout(() => {
      currentIndex--;
      renderCard();
      wordCard.classList.remove('slide-right');
    }, 140);
  }
}

function handleFinish() {
  if (currentMode === 'day') {
    const completedDays = getSavedSet(STORAGE_KEYS.COMPLETED_DAYS);
    completedDays.add(currentDay);
    saveSet(STORAGE_KEYS.COMPLETED_DAYS, completedDays);
    modalTitle.textContent = `Day ${currentDay} 완료!`;
    modalDesc.innerHTML = `${currentList.length}개 단어를 모두 공부했어요.<br />참 잘했어요! ⭐`;
  } else {
    modalTitle.textContent = '복습 완료!';
    modalDesc.innerHTML = `저장한 ${currentList.length}개 단어를 모두 다시 봤어요.<br />멋져요! 🎉`;
  }
  completeModal.classList.remove('hidden');
}

// TTS 발음 재생
function speakCurrentWord() {
  const item = currentList[currentIndex];
  if (!item || !('speechSynthesis' in window)) {
    alert('이 기기에서는 음성 재생(TTS)을 지원하지 않습니다.');
    return;
  }
  speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(item.word);
  utter.lang = 'en-US';
  utter.rate = speechRate;
  speechSynthesis.speak(utter);
}

// 이벤트 바인딩
function bindEvents() {
  document.getElementById('btn-today').addEventListener('click', () => {
    const completedDays = getSavedSet(STORAGE_KEYS.COMPLETED_DAYS);
    const availableDays = [...new Set(allWords.map(w => w.day))].sort((a, b) => a - b);
    const nextDay = availableDays.find(d => !completedDays.has(d)) || availableDays[0];
    startDayStudy(nextDay);
  });

  document.getElementById('btn-review').addEventListener('click', startReviewStudy);
  document.getElementById('btn-back').addEventListener('click', showHomeScreen);

  // 영어 단어 영역 터치 시 뜻 공개 / 숨김
  cardTapArea.addEventListener('click', () => {
    meaningBox.classList.toggle('hidden');
  });

  // 별표 북마크
  btnBookmark.addEventListener('click', () => {
    const item = currentList[currentIndex];
    const bookmarks = getSavedSet(STORAGE_KEYS.BOOKMARKS);
    if (bookmarks.has(item.id)) bookmarks.delete(item.id);
    else bookmarks.add(item.id);
    saveSet(STORAGE_KEYS.BOOKMARKS, bookmarks);
    renderCard();
  });

  // TTS 발음 및 속도 전환
  btnSpeak.addEventListener('click', speakCurrentWord);
  btnSpeed.addEventListener('click', () => {
    speechRate = speechRate === 1.0 ? 0.7 : 1.0;
    btnSpeed.textContent = speechRate === 1.0 ? '보통 1.0x' : '천천히 0.7x';
    btnSpeed.classList.toggle('slow', speechRate === 0.7);
  });

  // 이전/다음 클릭 보조
  document.getElementById('nav-prev').addEventListener('click', () => goCard('prev'));
  document.getElementById('nav-next').addEventListener('click', () => goCard('next'));

  // 터치 좌우 스와이프
  let touchStartX = 0;
  let touchEndX = 0;
  const viewport = document.getElementById('card-viewport');
  viewport.addEventListener('touchstart', e => {
    touchStartX = e.changedTouches[0].screenX;
  }, { passive: true });
  viewport.addEventListener('touchend', e => {
    touchEndX = e.changedTouches[0].screenX;
    const diff = touchEndX - touchStartX;
    if (diff < -55) goCard('next');
    else if (diff > 55) goCard('prev');
  }, { passive: true });

  // 완료 모달 닫기
  document.getElementById('btn-modal-home').addEventListener('click', () => {
    completeModal.classList.add('hidden');
    showHomeScreen();
  });
}

init();