export const languages = { ko: '한국어', en: 'English', zh: '简体中文', ja: '日本語' }
export type Locale = keyof typeof languages
export type LanguagePreference = Locale | 'auto'
export const languageKey = 'brainsunny.language'

// Each row lists Korean, English, Simplified Chinese, and Japanese in that order.
const messages = {
  siteTitle: ["BrainSunny — 브레인스토밍 보드", "BrainSunny — Brainstorming Board", "BrainSunny — 头脑风暴看板", "BrainSunny — ブレインストーミングボード"],
  language: ["언어", "Language", "语言", "言語"],
  automatic: ["자동", "Automatic", "自动", "自動"],
  defaultProject: ["기본 프로젝트", "Default project", "默认项目", "既定のプロジェクト"],
  defaultLine: ["빈 카테고리", "Empty category", "空分类", "空のカテゴリ"],
  defaultTopic: ["빈 주제", "Empty topic", "空主题", "空のテーマ"],
  defaultIdea: ["빈 의견", "Empty idea", "空想法", "空のアイデア"],
  defaultComment: ["빈 댓글", "Empty comment", "空评论", "空のコメント"],
  newLine: ["새 빨랫줄", "New clothesline", "新晾衣绳", "新しい物干しロープ"],
  addLine: ["빨랫줄 추가", "Add clothesline", "添加晾衣绳", "物干しロープを追加"],
  addTopic: ["주제 추가", "Add topic", "添加主题", "テーマを追加"],
  addIdea: ["의견 추가", "Add idea", "添加想法", "アイデアを追加"],
  addComment: ["댓글 추가", "Add comment", "添加评论", "コメントを追加"],
  editLine: ["빨랫줄 이름 수정", "Rename clothesline", "重命名晾衣绳", "物干しロープの名前を変更"],
  editTopic: ["주제 수정", "Edit topic", "编辑主题", "テーマを編集"],
  editIdea: ["의견 수정", "Edit idea", "编辑想法", "アイデアを編集"],
  editComment: ["댓글 수정", "Edit comment", "编辑评论", "コメントを編集"],
  sky: ["하늘", "Sky blue", "天蓝色", "空色"],
  sun: ["노랑", "Yellow", "黄色", "黄色"],
  lilac: ["보라", "Lilac", "淡紫色", "薄紫"],
  mint: ["초록", "Mint green", "薄荷绿", "ミントグリーン"],
  peach: ["분홍", "Pink", "粉色", "ピンク"],
  save: ["저장", "Save", "保存", "保存"],
  cancel: ["취소", "Cancel", "取消", "キャンセル"],
  close: ["닫기", "Close", "关闭", "閉じる"],
  verticalScroll: ["빨랫줄 보드 세로 스크롤", "Scroll board vertically", "垂直滚动看板", "ボードを縦にスクロール"],
  swipe: ["좌우로 밀어 메모 더 보기", "Swipe sideways to see more notes", "左右滑动查看更多便签", "左右にスワイプして他のメモを表示"],
  textConflict: ["다른 사람이 이 글을 먼저 수정했습니다. 변경 내용을 복사한 뒤 글을 다시 열어 주세요.", "Someone else edited this text. Copy your changes, then reopen the editor.", "其他人已编辑这段文字。请复制你的改动，然后重新打开编辑器。", "別の参加者が先に編集しました。変更内容をコピーしてから開き直してください。"],
  missingText: ["수정할 글을 찾을 수 없습니다.", "The text to edit could not be found.", "找不到要编辑的文字。", "編集する文章が見つかりません。"],
  missingAddTarget: ["추가할 위치를 찾을 수 없습니다.", "The item to add to could not be found.", "找不到添加位置。", "追加先が見つかりません。"],
  genericError: ["작업을 완료할 수 없습니다.", "The action could not be completed.", "无法完成此操作。", "操作を完了できませんでした。"],
  settingsError: ["이 브라우저에 설정을 저장할 수 없습니다.", "Settings could not be saved in this browser.", "无法在此浏览器中保存设置。", "このブラウザーに設定を保存できませんでした。"],
  storageError: ["브라우저 저장 공간에 저장할 수 없습니다. JSON으로 내보내 주세요.", "Browser storage failed. Export the project as JSON.", "无法保存到浏览器。请将项目导出为 JSON。", "ブラウザーに保存できませんでした。プロジェクトを JSON で書き出してください。"],
  loginLinkError: ["로그인 링크를 확인할 수 없습니다. 링크를 요청한 브라우저에서 새로 요청해 주세요.", "The sign-in link could not be verified. Request a new one in this browser.", "无法验证登录链接。请在此浏览器中重新申请。", "ログインリンクを確認できませんでした。このブラウザーで再発行してください。"],
  joined: ["공동 프로젝트에 참여했습니다.", "You joined the shared project.", "已加入共享项目。", "共同プロジェクトに参加しました。"],
  unsaved: ["입력한 내용을 저장하거나 취소해 주세요.", "Save or cancel your changes first.", "请先保存或取消更改。", "入力内容を保存するか、キャンセルしてください。"],
  emptyText: ["내용을 입력해 주세요.", "Enter some text.", "请输入内容。", "内容を入力してください。"],
  promoted: ["의견을 새 주제로 걸었습니다.", "The idea was added as a new topic.", "已将想法添加为新主题。", "アイデアを新しいテーマとして追加しました。"],
  missingTopicMove: ["이동할 포스트잇 또는 빨랫줄을 찾을 수 없습니다.", "The topic or destination clothesline could not be found.", "找不到主题或目标晾衣绳。", "移動するテーマまたは移動先の物干しロープが見つかりません。"],
  staleIdeaMove: ["이동할 의견이나 대상 주제가 변경되었습니다.", "The idea or destination topic has changed.", "要移动的想法或目标主题已发生变化。", "移動するアイデアまたは移動先のテーマが変更されました。"],
  ideaMoved: ["의견을 옮겼습니다.", "Idea moved.", "想法已移动。", "アイデアを移動しました。"],
  missingLineMove: ["이동할 빨랫줄을 찾을 수 없습니다.", "The clothesline could not be found.", "找不到要移动的晾衣绳。", "移動する物干しロープが見つかりません。"],
  invalidImport: ["BrainSunny에서 내보낸 JSON 파일을 선택해 주세요.", "Choose a JSON file exported from BrainSunny.", "请选择从 BrainSunny 导出的 JSON 文件。", "BrainSunny から書き出した JSON ファイルを選択してください。"],
  copiedProject: ["내 프로젝트에 사본을 만들었습니다.", "A copy was added to your projects.", "已在我的项目中创建副本。", "自分のプロジェクトにコピーを作成しました。"],
  removeMemberQuestion: ["{email} 님의 접근 권한을 해제할까요?", "Remove access for {email}?", "移除 {email} 的访问权限吗？", "{email} のアクセス権を解除しますか？"],
  signInSent: ["이메일로 보낸 로그인 링크를 이 브라우저에서 열어 주세요.", "Open the sign-in link from your email in this browser.", "请在此浏览器中打开邮件中的登录链接。", "メールで届いたログインリンクをこのブラウザーで開いてください。"],
  tutorial: ["조작 튜토리얼", "How to use BrainSunny", "使用指南", "操作ガイド"],
  emailLogin: ["이메일로 로그인", "Sign in by email", "通过电子邮件登录", "メールでログイン"],
  shareProject: ["프로젝트 공유", "Share project", "共享项目", "プロジェクトを共有"],
  settings: ["설정", "Settings", "设置", "設定"],
  moveIdea: ["의견 이동", "Move idea", "移动想法", "アイデアを移動"],
  projectMenu: ["프로젝트 메뉴", "Project menu", "项目菜单", "プロジェクトメニュー"],
  accountStorage: ["계정에 저장", "Saved to account", "保存到账号", "アカウントに保存"],
  browserStorage: ["브라우저 저장", "Browser storage", "浏览器存储", "ブラウザーに保存"],
  signOut: ["로그아웃", "Sign out", "退出登录", "ログアウト"],
  signIn: ["로그인", "Sign in", "登录", "ログイン"],
  ownerInvite: ["소유자가 초대 링크를 발급할 수 있습니다.", "The owner can create an invite link.", "项目所有者可以生成邀请链接。", "所有者が招待リンクを発行できます。"],
  share: ["공유", "Share", "共享", "共有"],
  closeMenu: ["프로젝트 메뉴 닫기", "Close project menu", "关闭项目菜单", "プロジェクトメニューを閉じる"],
  projects: ["프로젝트", "Projects", "项目", "プロジェクト"],
  ownProjects: ["내 프로젝트", "My projects", "我的项目", "自分のプロジェクト"],
  sharedProjects: ["공동 프로젝트", "Shared projects", "共享项目", "共同プロジェクト"],
  createProject: ["프로젝트 만들기", "Create project", "创建项目", "プロジェクトを作成"],
  projectName: ["프로젝트 이름", "Project name", "项目名称", "プロジェクト名"],
  newProject: ["새 프로젝트", "New project", "新建项目", "新しいプロジェクト"],
  importProject: ["프로젝트 불러오기", "Import project", "导入项目", "プロジェクトを読み込む"],
  exportJson: ["JSON 내보내기", "Export JSON", "导出 JSON", "JSON を書き出す"],
  inviteReceived: ["공동 프로젝트 초대가 도착했습니다.", "You received an invitation to a shared project.", "你收到了共享项目邀请。", "共同プロジェクトへの招待が届きました。"],
  signInToJoin: ["로그인하여 참여", "Sign in to join", "登录并加入", "ログインして参加"],
  inviteUnavailable: ["이 배포에는 협업 연결이 필요합니다.", "Collaboration is unavailable on this site.", "此站点尚未启用协作。", "このサイトでは共同編集を利用できません。"],
  board: ["빨랫줄 보드", "Clothesline board", "晾衣绳看板", "物干しロープボード"],
  accountLoadError: ["계정의 프로젝트를 불러올 수 없습니다.", "Your projects could not be loaded.", "无法加载账号中的项目。", "アカウントのプロジェクトを読み込めませんでした。"],
  retry: ["다시 시도", "Try again", "重试", "再試行"],
  loading: ["프로젝트를 불러오는 중…", "Loading project…", "正在加载项目…", "プロジェクトを読み込み中…"],
  lineNameHint: ["클릭하여 빨랫줄 이름 수정", "Click to rename the clothesline", "点击重命名晾衣绳", "クリックして物干しロープの名前を変更"],
  lineName: ["빨랫줄 이름", "Clothesline name", "晾衣绳名称", "物干しロープの名前"],
  reorderLine: ["빨랫줄 순서 변경 (위쪽·아래쪽 화살표)", "Reorder clothesline (Up or Down arrow)", "调整晾衣绳顺序（上或下方向键）", "物干しロープの順序を変更（上下矢印キー）"],
  addToLine: ["{line} 빨랫줄에 주제 추가", "Add a topic to {line}", "向 {line} 添加主题", "{line} にテーマを追加"],
  ropeHint: ["빨랫줄을 더블클릭하여 주제 추가", "Double-click to add a topic or drag to reorder", "双击添加主题，拖动调整顺序", "ダブルクリックでテーマを追加、ドラッグで並べ替え"],
  ideaCount: ["의견 {count}개", "Ideas: {count}", "{count} 条想法", "アイデア {count} 件"],
  topicTitle: ["주제 제목", "Topic title", "主题标题", "テーマのタイトル"],
  editTopicTitle: ["주제 제목 수정", "Edit topic title", "编辑主题标题", "テーマのタイトルを編集"],
  topicBody: ["주제 본문", "Topic description", "主题正文", "テーマの本文"],
  editTopicBody: ["주제 본문 수정", "Edit topic description", "编辑主题正文", "テーマの本文を編集"],
  addBody: ["본문 추가", "Add description", "添加正文", "本文を追加"],
  topicConfirmed: ["의견 확정됨", "Idea confirmed", "想法已确认", "確定したアイデアあり"],
  sourceIdea: ["출처 의견", "Source idea", "原始想法", "元のアイデア"],
  ideaDetails: ["{idea} 좋아요 {likes}개 댓글 {comments}개", "{idea}. Likes: {likes}. Comments: {comments}.", "{idea}，{likes} 个赞，{comments} 条评论", "{idea}、いいね {likes} 件、コメント {comments} 件"],
  confirmed: ["확정됨", "Confirmed", "已确认", "確定済み"],
  idea: ["의견", "Idea", "想法", "アイデア"],
  commentCount: ["댓글 {count}개", "Comments: {count}", "{count} 条评论", "コメント {count} 件"],
  comment: ["댓글", "Comment", "评论", "コメント"],
  unconfirm: ["확정 취소", "Undo confirmation", "取消确认", "確定を取り消す"],
  confirmIdea: ["의견 확정", "Confirm idea", "确认想法", "アイデアを確定"],
  like: ["좋아요", "Like", "赞", "いいね"],
  colors: ["포스트잇 색상", "Note color", "便签颜色", "メモの色"],
  mobileUi: ["모바일 UI 호환", "Mobile layout", "移动端布局", "モバイル表示"],
  mobileDescription: ["빨랫줄을 좌우로 밀어 메모를 볼 수 있습니다. 추가 버튼과 보드 오른쪽 세로 스크롤바를 사용합니다.", "Swipe across a clothesline to see more notes. Use the add buttons and the vertical scrollbar on the right.", "左右滑动晾衣绳查看更多便签。可以使用添加按钮和右侧的垂直滚动条。", "物干しロープを左右にスワイプしてメモを表示できます。追加ボタンと右側の縦スクロールバーを使えます。"],
  contact: ["문의", "Contact", "联系我们", "お問い合わせ"],
  destinationLine: ["이동할 빨랫줄", "Destination clothesline", "目标晾衣绳", "移動先の物干しロープ"],
  chooseLine: ["빨랫줄 선택", "Choose a clothesline", "选择晾衣绳", "物干しロープを選択"],
  destinationTopic: ["이동할 주제", "Destination topic", "目标主题", "移動先のテーマ"],
  chooseTopic: ["주제 선택", "Choose a topic", "选择主题", "テーマを選択"],
  noDestination: ["이 빨랫줄에는 이동할 수 있는 주제가 없습니다.", "This clothesline has no other topics to move the idea to.", "此晾衣绳上没有可移入的其他主题。", "この物干しロープに移動先となるテーマがありません。"],
  move: ["이동", "Move", "移动", "移動"],
  tutorialProject: ["로고 왼쪽 메뉴에서 새 프로젝트를 만들거나 다른 프로젝트를 엽니다.", "Use the menu to the left of the logo to create or open a project.", "使用标志左侧的菜单创建或打开项目。", "ロゴの左にあるメニューで、プロジェクトを作成したり開いたりできます。"],
  clothesline: ["빨랫줄", "Clotheslines", "晾衣绳", "物干しロープ"],
  tutorialLine: ["태양을 클릭하면 빨랫줄이 생깁니다. 이름을 클릭하면 수정할 수 있고, 줄이나 손잡이를 위아래로 끌면 순서를 바꿀 수 있습니다.", "Click the sun to add a clothesline. Click its name to edit it, or drag the rope or handle up or down to reorder it.", "点击太阳添加晾衣绳。点击名称可编辑，上下拖动绳子或手柄可调整顺序。", "太陽をクリックして物干しロープを追加できます。名前をクリックして編集し、ロープかハンドルを上下にドラッグして並べ替えます。"],
  horizontalScroll: ["가로 스크롤", "Horizontal scrolling", "横向滚动", "横スクロール"],
  tutorialSwipe: ["빨랫줄이나 제목 행을 좌우로 밀면 옆에 있는 메모를 볼 수 있습니다.", "Swipe the rope or its heading sideways to see more notes.", "左右滑动晾衣绳或标题栏查看更多便签。", "物干しロープやタイトル行を左右にスワイプすると、横に並ぶメモを表示できます。"],
  notesAndComments: ["포스트잇과 댓글", "Notes and comments", "便签和评论", "メモとコメント"],
  tutorialAddMobile: ["빨랫줄의 주제 추가 버튼을 누르면 주제 입력칸이 열립니다. 카드를 펼치면 의견 추가와 댓글 추가 버튼이 나타납니다.", "Tap Add topic on a clothesline to open the editor. Expand cards to find the Add idea and Add comment buttons.", "点击晾衣绳上的添加主题打开编辑器。展开卡片可看到添加想法和添加评论按钮。", "物干しロープのテーマ追加ボタンで入力欄を開きます。カードを展開するとアイデアやコメントの追加ボタンが表示されます。"],
  tutorialAddDesktop: ["빨랫줄을 더블클릭하면 주제, 주제를 더블클릭하면 의견, 의견을 더블클릭하면 댓글 입력칸이 열립니다.", "Double-click a clothesline to add a topic, a topic to add an idea, or an idea to add a comment.", "双击晾衣绳添加主题，双击主题添加想法，双击想法添加评论。", "物干しロープをダブルクリックしてテーマを、テーマからアイデアを、アイデアからコメントを追加できます。"],
  tutorialExpand: ["카드에 초점을 둔 뒤 + 키로도 추가할 수 있습니다. 카드 여백이나 개수를 누르면 하위 내용이 펼쳐집니다.", "Focus a card and press + to add an item. Click the card background or count to expand it.", "聚焦卡片后按 + 也可添加内容。点击卡片空白处或数量可展开。", "カードにフォーカスして + キーでも追加できます。カードの余白や件数をクリックすると展開します。"],
  editText: ["텍스트 수정", "Editing text", "编辑文字", "テキストを編集"],
  tutorialEdit: ["글자를 클릭해 바로 수정하고 체크 버튼으로 저장합니다. Esc를 누르면 취소됩니다.", "Click text to edit it. Select the checkmark to save or press Esc to cancel.", "点击文字直接编辑，点击对勾保存，按 Esc 取消。", "テキストをクリックして編集します。チェックボタンで保存し、Esc キーでキャンセルできます。"],
  moveTopic: ["주제 이동", "Move topics", "移动主题", "テーマを移動"],
  tutorialTopicMove: ["대주제 카드를 눌러 같은 줄의 다른 위치나 다른 빨랫줄로 옮깁니다.", "Drag a topic to another position on its clothesline or to a different clothesline.", "拖动主题卡片，在同一条绳上调整位置或移到另一条绳上。", "テーマカードをドラッグして、同じロープ内の別の位置や他のロープへ移動できます。"],
  tutorialIdeaMoveMobile: ["의견 이동을 누르고 빨랫줄과 주제를 선택합니다.", "Tap Move idea and choose the destination clothesline and topic.", "点击移动想法，然后选择目标晾衣绳和主题。", "アイデアを移動を押し、移動先の物干しロープとテーマを選びます。"],
  tutorialIdeaMoveDesktop: ["의견 카드를 옮길 주제 카드 위에 놓습니다.", "Drop an idea on the topic you want to move it to.", "将想法卡片拖放到目标主题卡片上。", "アイデアカードを移動先のテーマカードにドロップします。"],
  promoteIdea: ["의견을 주제로 만들기", "Make an idea a topic", "将想法设为主题", "アイデアからテーマを作成"],
  tutorialPromote: ["의견 카드를 누른 채 빨랫줄까지 끌고 가서 놓습니다.", "Drag an idea and drop it on an exposed part of the rope.", "将想法卡片拖到绳子的空白处并放下。", "アイデアカードをロープの空いている部分にドラッグして離します。"],
  joinInstructions: ["공동 프로젝트에 참여하려면 로그인하세요.", "Sign in to join the shared project.", "请登录以加入共享项目。", "共同プロジェクトに参加するにはログインしてください。"],
  email: ["이메일", "Email", "电子邮件", "メールアドレス"],
  sendLoginLink: ["로그인 링크 보내기", "Send sign-in link", "发送登录链接", "ログインリンクを送信"],
  continueLocal: ["로그인 없이 계속(로컬 저장)", "Continue without signing in (local storage)", "无需登录，继续使用（本地存储）", "ログインせずに続ける（ローカル保存）"],
  localAvailable: ["이 환경에서는 로컬 저장을 사용할 수 있습니다.", "Local storage is available on this site.", "此站点支持本地存储。", "このサイトではローカル保存を利用できます。"],
  inviteLink: ["초대 링크", "Invite link", "邀请链接", "招待リンク"],
  linkCopied: ["초대 링크를 복사했습니다.", "Invite link copied.", "已复制邀请链接。", "招待リンクをコピーしました。"],
  copyLink: ["링크 복사", "Copy link", "复制链接", "リンクをコピー"],
  newInvite: ["새 링크 발급", "Create a new link", "生成新链接", "新しいリンクを発行"],
  members: ["프로젝트 멤버", "Project members", "项目成员", "プロジェクトメンバー"],
  memberHeading: ["참여 멤버", "Members", "成员", "参加メンバー"],
  removeAccess: ["접근 해제", "Remove access", "移除访问权限", "アクセス権を解除"],
  localShare: ["공동 편집에는 Supabase 연결이 필요합니다. 개인 보드는 JSON으로 내보내 공유할 수 있습니다.", "Collaborative editing requires a Supabase connection. Export your board as JSON to share it.", "协作编辑需要连接 Supabase。你可以将看板导出为 JSON 后分享。", "共同編集には Supabase 接続が必要です。個人のボードは JSON で書き出して共有できます。"],
  invalidBoard: ["공동 프로젝트 데이터를 읽을 수 없습니다.", "The shared project data could not be read.", "无法读取共享项目数据。", "共同プロジェクトのデータを読み込めませんでした。"],
  saveConflict: ["여러 변경이 동시에 발생했습니다. 잠시 후 다시 저장해 주세요.", "Several changes occurred at once. Try saving again in a moment.", "多项更改同时发生，请稍后重试保存。", "複数の変更が重なりました。少し待ってから保存し直してください。"],
  signInRequired: ["로그인이 필요합니다.", "Sign-in is required.", "请先登录。", "ログインが必要です。"],
  cannotShare: ["프로젝트를 공유할 수 없습니다.", "This project could not be shared.", "无法共享此项目。", "プロジェクトを共有できませんでした。"],
  ownerInviteOnly: ["프로젝트 소유자만 초대 링크를 관리할 수 있습니다.", "Only the project owner can manage invite links.", "只有项目所有者可以管理邀请链接。", "招待リンクを管理できるのはプロジェクトの所有者だけです。"],
  invalidInvite: ["유효한 초대 링크가 아닙니다.", "This invite link is invalid.", "邀请链接无效。", "この招待リンクは無効です。"],
  ownerMembersOnly: ["프로젝트 소유자만 멤버를 관리할 수 있습니다.", "Only the project owner can manage members.", "只有项目所有者可以管理成员。", "メンバーを管理できるのはプロジェクトの所有者だけです。"],
  cannotRemove: ["이 멤버를 제거할 수 없습니다.", "This member could not be removed.", "无法移除此成员。", "このメンバーを削除できませんでした。"],
  noEditPermission: ["프로젝트를 편집할 권한이 없습니다.", "You do not have permission to edit this project.", "你没有编辑此项目的权限。", "このプロジェクトを編集する権限がありません。"],
  noVotePermission: ["확정 또는 좋아요를 변경할 권한이 없습니다.", "You do not have permission to change these confirmations or likes.", "你没有更改这些确认状态或点赞的权限。", "この確定状態やいいねを変更する権限がありません。"],
}

export type MessageKey = keyof typeof messages
export type Translate = (key: MessageKey, params?: Record<string, string | number>) => string
const languageIndex = { ko: 0, en: 1, zh: 2, ja: 3 }

function isLocale(value: string): value is Locale {
  return Object.hasOwn(languages, value)
}

export function readLanguagePreference(): LanguagePreference {
  try {
    const saved = localStorage.getItem(languageKey)
    if (saved && isLocale(saved)) return saved
  } catch { /* Use the browser preference when storage is unavailable. */ }
  return 'auto'
}

export function resolveLocale(preference: LanguagePreference): Locale {
  if (preference !== 'auto') return preference
  for (const language of [...(navigator.languages ?? []), navigator.language]) {
    const base = language?.toLowerCase().split('-')[0]
    if (base && isLocale(base)) return base
  }
  return 'ko'
}

export function translate(locale: Locale, key: MessageKey, params?: Record<string, string | number>) {
  return messages[key][languageIndex[locale]].replace(/\{(\w+)\}/g, (placeholder, name: string) =>
    params?.[name] === undefined ? placeholder : String(params[name]))
}

export class AppError extends Error {
  constructor(readonly key: MessageKey) {
    super(messages[key][0])
  }
}

const serverErrorKeys: MessageKey[] = [
  'signInRequired', 'cannotShare', 'ownerInviteOnly', 'invalidInvite',
  'ownerMembersOnly', 'cannotRemove', 'noEditPermission', 'noVotePermission',
]

export function errorMessageKey(error: unknown): MessageKey {
  if (error instanceof AppError) return error.key
  const message = (error as { message?: string } | null)?.message
  return serverErrorKeys.find(key => messages[key][0] === message) ?? 'genericError'
}
