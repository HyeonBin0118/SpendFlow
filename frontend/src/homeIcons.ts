export const homeIcons = [
	'블루 카드',
	'민트 지갑',
	'소비 그래프',
	'돼지저금통',
	'SF 심볼',
	'글래스 지갑',
].map((name, index) => ({
	id: index + 1,
	name,
	path: '/home-' + (index + 1) + '/',
	image: index === 3 ? '/apple-touch-icon.png' : '/touch-' + (index + 1) + '.png',
}));
