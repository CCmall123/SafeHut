// 菜品视觉映射：name -> { emoji, palette }
// 云函数已返回 imageUrl，这里作为兜底（仅无图片时使用）

const palette = [
  { bg: 'linear-gradient(135deg, #E8F4EF 0%, #C8E6D5 100%)', text: '#3D8570' },
  { bg: 'linear-gradient(135deg, #FFF1E6 0%, #FFD9B8 100%)', text: '#B86A2E' },
  { bg: 'linear-gradient(135deg, #FBE8E8 0%, #F4C8C8 100%)', text: '#A14B4B' },
  { bg: 'linear-gradient(135deg, #FFF8D6 0%, #F2E5A8 100%)', text: '#8A7320' },
  { bg: 'linear-gradient(135deg, #E6F0FF 0%, #B8D4F0 100%)', text: '#3A5A8A' },
  { bg: 'linear-gradient(135deg, #F5E8F2 0%, #E0C4D9 100%)', text: '#7A4670' },
  { bg: 'linear-gradient(135deg, #E8F4EE 0%, #C2DCC8 100%)', text: '#3F6B4E' },
  { bg: 'linear-gradient(135deg, #FFEDD5 0%, #F0CCA0 100%)', text: '#9A5A1A' },
];

// 25 道系统菜的专属 emoji + 配色（按风格分组）
const map = {
  // 早餐
  '葱油饼':          { emoji: '🥞', palette: 1 },
  '小笼包':          { emoji: '🥟', palette: 0 },
  '皮蛋瘦肉粥':      { emoji: '🍚', palette: 3 },
  '豆浆油条':        { emoji: '🥖', palette: 3 },
  '三明治':          { emoji: '🥪', palette: 1 },
  // 家常
  '番茄炒蛋':        { emoji: '🍳', palette: 1 },
  '蒜蓉西兰花':      { emoji: '🥦', palette: 0 },
  '番茄牛腩煲':      { emoji: '🍲', palette: 2 },
  '紫菜蛋花汤':      { emoji: '🍜', palette: 4 },
  '清炒时蔬':        { emoji: '🥬', palette: 0 },
  '红烧肉':          { emoji: '🥩', palette: 2 },
  '蛋炒饭':          { emoji: '🍚', palette: 1 },
  // 麻辣
  '宫保鸡丁':        { emoji: '🥜', palette: 2 },
  '麻婆豆腐':        { emoji: '🌶️', palette: 2 },
  '可乐鸡翅':        { emoji: '🍗', palette: 1 },
  '酸辣土豆丝':      { emoji: '🥔', palette: 3 },
  // 汤品
  '冬瓜排骨汤':      { emoji: '🍵', palette: 0 },
  // 快手
  '青椒肉丝':        { emoji: '🫑', palette: 0 },
  // 海鲜
  '清蒸鱼':          { emoji: '🐟', palette: 4 },
  // 凉菜
  '凉拌黄瓜':        { emoji: '🥒', palette: 0 },
  // 面食
  '西红柿鸡蛋面':    { emoji: '🍝', palette: 2 },
  // 西餐
  '香煎三文鱼':      { emoji: '🍣', palette: 4 },
  // 煲汤
  '玉米排骨汤':      { emoji: '🌽', palette: 3 },
  // 蒸菜
  '蒜蓉蒸虾':        { emoji: '🦐', palette: 2 },
  // 豆腐
  '肉末豆腐':        { emoji: '🍢', palette: 1 },
};

// 未收录菜名 → 按风格/食材/名称哈希选用 emoji
const fallbackEmojis = ['🍛', '🥘', '🍜', '🥗', '🍱', '🍙', '🍠', '🌮', '🥙', '🥗', '🧆', '🥟', '🍢', '🍣', '🥮', '🍤', '🍥', '🥟', '🫔', '🧁', '🍰', '🥧', '🍮', '🍯', '🍡', '🍧', '🍨', '🍦'];

function pickVisual(recipe) {
  if (!recipe) return { emoji: '🍽️', bg: palette[0].bg, text: palette[0].text };
  const known = map[recipe.name];
  if (known) {
    return {
      emoji: known.emoji,
      bg: palette[known.palette].bg,
      text: palette[known.palette].text,
    };
  }
  // 按主食材猜
  const ing = (recipe.ingredients && recipe.ingredients[0] && recipe.ingredients[0].name) || '';
  let emoji = null;
  if (/蛋|egg/i.test(ing)) emoji = '🥚';
  else if (/牛|排|猪|肉|鸡|虾|鱼/i.test(ing)) emoji = '🍖';
  else if (/豆腐/i.test(ing)) emoji = '🍢';
  else if (/面|饭|粥/i.test(ing)) emoji = '🍚';
  else if (/汤/i.test(ing)) emoji = '🍵';
  else if (/番茄|西红柿/i.test(ing)) emoji = '🍅';
  else if (/土豆/i.test(ing)) emoji = '🥔';
  else if (/青椒|椒|辣椒/i.test(ing)) emoji = '🌶️';
  else if (/黄瓜|西|兰/i.test(ing)) emoji = '🥬';
  if (!emoji) {
    // 未知菜：按 name 哈希从大池子里取，每道菜都不一样
    const h = hash(recipe.name || ing || 'x');
    emoji = fallbackEmojis[Math.abs(h) % fallbackEmojis.length];
  }
  const idx = Math.abs(hash(recipe.name || '')) % palette.length;
  return { emoji, bg: palette[idx].bg, text: palette[idx].text };
}

function hash(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = ((h << 5) - h) + s.charCodeAt(i);
  return h;
}

module.exports = { pickVisual };
