import type { ComponentPropsWithRef } from 'react';
import { editMoney, formatMoneyInput } from './money';

type Props = Omit<ComponentPropsWithRef<'input'>, 'value' | 'onChange' | 'type' | 'inputMode'> & {
	amount: number | null;
	onAmount: (value: number | null) => void;
	digits?: number;
};

export function MoneyInput({ amount, onAmount, digits = 9, ...props }: Props) {
	const display = formatMoneyInput(amount);
	return (
		<input
			{...props}
			type="text"
			inputMode="numeric"
			autoComplete="off"
			value={display}
			onChange={(event) => {
				const field = event.currentTarget;
				const result = editMoney(
					display,
					field.value,
					field.selectionStart ?? field.value.length,
					(event.nativeEvent as InputEvent).inputType,
					digits,
				);
				// Set the formatted value before React restores the controlled field, preserving the edit position.
				field.value = result.text;
				field.setSelectionRange(result.caret, result.caret);
				if (result.text !== display) onAmount(result.amount);
			}}
		/>
	);
}
