export function parseSamsungSMS(message: string, now = Date.now()) {
	const lines = message
		.split(/\r?\n/)
		.map((line) => line.trim())
		.filter(Boolean);

	// 카드번호 및 승인 여부
	const headers = lines.filter((line) => /^삼성\s*\d{4}/.test(line));
	const card = headers[0]?.match(/^삼성\s*(\d{4})\s*(승인\s*취소|취소|승인)(?=\s|$)/);
	const cancelled = card?.[2].includes('취소');
	if (
		headers.length !== 1 ||
		/거절|실패|취소\s*(?:불가|요청|예정)/.test(message) ||
		(!cancelled && /취소/.test(message)) ||
		lines.filter((line) => /^[\d,]+원\s+/.test(line)).length !== 1 ||
		lines.filter((line) => /^\d{2}\/\d{2}\s+/.test(line)).length !== 1
	) {
		throw new Error('거래 구분 불명확');
	}

	// 결제 금액 및 결제 방식
	const payment = lines
		.find((line) => /^[\d,]+원\s+/.test(line))
		?.match(/^(\d+|\d{1,3}(?:,\d{3})+)원\s+(일시불|(\d{1,3})개월)$/);

	// 결제 날짜, 시간, 사용처
	const transaction = lines
		.find((line) => /^\d{2}\/\d{2}\s+/.test(line))
		?.match(/^(\d{2})\/(\d{2})\s+(\d{2}:\d{2})\s+(.+)$/);

	if (!card || !payment || !transaction) {
		throw new Error('지원하지 않는 문자 형식');
	}

	const amount = Number(payment[1].replace(/,/g, ''));

	if ((payment[3] && Number(payment[3]) < 1) || !Number.isSafeInteger(amount) || amount <= 0) {
		throw new Error('잘못된 결제 금액');
	}

	// 한국 시간 기준 연도 추정
	const today = new Date(now + 9 * 60 * 60 * 1000);

	let year = today.getUTCFullYear();

	const month = Number(transaction[1]);
	const day = Number(transaction[2]);

	if (month > today.getUTCMonth() + 1 || (month === today.getUTCMonth() + 1 && day > today.getUTCDate())) {
		year--;
	}

	const date = new Date(Date.UTC(year, month - 1, day));

	if (date.getUTCMonth() + 1 !== month || date.getUTCDate() !== day) {
		throw new Error('잘못된 결제 날짜');
	}

	const [hour, minute] = transaction[3].split(':').map(Number);

	if (hour > 23 || minute > 59) {
		throw new Error('잘못된 결제 시간');
	}

	return {
		card_company: 'samsung',
		card_last4: card[1],
		amount: amount,
		transaction_date: `${year}-${transaction[1]}-${transaction[2]}`,
		transaction_time: transaction[3],
		merchant: transaction[4],
		payment_type: payment[2] === '일시불' ? 'lump_sum' : 'installment',
		installment_months: payment[3] ? Number(payment[3]) : null,
		transaction_type: cancelled ? 'cancellation' : 'approval',
	};
}
