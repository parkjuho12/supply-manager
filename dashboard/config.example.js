// n8n 백엔드 주소와 화면 문구. 이 파일을 config.js로 복사한 뒤 값을 채우세요.
window.BOARD_CONFIG = {
  API_URL: 'https://YOUR_N8N_HOST/webhook/supply-overview',
  UPLOAD_URL: 'https://YOUR_N8N_HOST/webhook/stock-upload',   // 재고 올리기 (n8n 흐름 F)
  DEPT: '학과 이름',          // 학교 신청 양식의 '신청학과' 칸
  TITLE: '소모품 관리',       // 페이지 이름 (왼쪽 위, 브라우저 탭)
  DESC: '',                  // 이름 아래에 붙는 한 줄 설명 (비워 두면 안 나와요)
  BOT_URL: 'https://t.me/YOUR_BOT_USERNAME',   // 기록·승인은 텔레그램에서
  REFRESH_SEC: 60,
  LOG_ROWS: 10,          // 기록 탭: 이 건수를 넘으면 목록 안에서 스크롤
};
