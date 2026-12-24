// Keep the editable representation identical even when the device disables digit grouping.
export function formatMoneyInput(amount: number | null) {
	return amount === null ? '' : String(amount).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export function editMoney(previous: string, raw: string, caret: number, inputType: string, digits: number) {
	const strip = (s: string) => s.replaceAll(',', '');
	let value = strip(raw);
	let right = strip(raw.slice(caret)).length;
	const old = strip(previous);
	if (!/^[\d,]*$/.test(raw) || value.length > digits) {
		return { text: previous, amount: old ? Number(old) : null, caret: Math.max(0, caret + previous.length - raw.length) };
	}
	// Deleting just a separator should remove the digit on the intended side.
	if (value === old && raw.length === previous.length - 1 && previous[caret] === ',') {
		const backward = inputType === 'deleteContentBackward';
		if (backward || inputType === 'deleteContentForward') {
			const index = value.length - right - (backward ? 1 : 0);
			value = value.slice(0, index) + value.slice(index + 1);
			if (!backward) right--;
		}
	}
	const amount = value ? Number(value) : null;
	const text = formatMoneyInput(amount);
	let position = text.length;
	while (position > 0 && right > 0) {
		if (text[--position] !== ',') right--;
	}
	if (position && text[position - 1] === ',' && raw[caret] === ',') position--;
	return { text, amount, caret: position };
}
