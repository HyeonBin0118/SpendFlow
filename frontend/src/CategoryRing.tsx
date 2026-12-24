import { Sector } from 'recharts';
import { useState } from 'react';
const shortName = (name: string) =>
	Array.from(name).length > 5 ? Array.from(name).slice(0, 4).join('') + '…' : name;
type Slice = { name: string; color: string; value: number };
export function CategoryRing({ data }: { data: Slice[] }) {
	const [selected, setSelected] = useState('');
	const total = data.reduce((sum, d) => sum + d.value, 0);
	let offset = 0;
	const parts = [];
	for (const slice of data) {
		const ratio = slice.value / total;
		const angle = (offset + ratio / 2) * Math.PI * 2 - Math.PI / 2;
		parts.push({ ...slice, ratio, offset, x: Math.cos(angle), y: Math.sin(angle), labelY: 0 });
		offset += ratio;
	}
	for (const sign of [-1, 1]) {
		const side = parts
			.slice(0, 6)
			.filter((p) => (p.x >= 0 ? 1 : -1) === sign)
			.sort((a, b) => a.y - b.y);
		side.forEach((p, i) => {
			p.labelY = side.length === 1 ? 100 + p.y * 58 : 30 + (i * 140) / (side.length - 1);
		});
	}
	const focus = parts.find((p) => p.name === selected);
	return (
		<div className="ring">
			<svg viewBox="0 0 360 200" aria-label="카테고리별 소비 비율">
				{parts.map((p) => {
					const right = p.x >= 0;
					const x = 180 + p.x * 54,
						y = 100 + p.y * 54;
					const pct = p.ratio * 100;
					const sweep = p.ratio * 360;
					const gap = parts.length === 1 ? 0 : Math.min(1.8, sweep * 0.1);
					const start = 90 - p.offset * 360;
					const width = focus === p ? 15 : 12;
					return (
						<g
							key={p.name}
							role="button"
							tabIndex={0}
							onKeyDown={(e) => {
								if (e.key === 'Enter') setSelected(p.name);
							}}
							onClick={() => setSelected(p.name === selected ? '' : p.name)}
							aria-label={p.name + ' ' + p.value.toLocaleString() + '원'}
						>
							<Sector
								cx={180}
								cy={100}
								innerRadius={54 - width}
								outerRadius={54 + width}
								startAngle={start - gap / 2}
								endAngle={start - sweep + gap / 2}
								fill={p.color}
								cornerRadius={Math.min(5, sweep * 0.23)}
							/>
							{p.labelY > 0 && (
								<>
									<polyline
										points={[
											[x, y],
											[180 + p.x * 73, 100 + p.y * 73],
											[right ? 263 : 97, p.labelY],
											[right ? 270 : 90, p.labelY],
										]
											.map((a) => a.join(','))
											.join(' ')}
										stroke={p.color}
										strokeWidth="1.5"
										fill="none"
									/>
									<circle cx={x} cy={y} r="3" fill={p.color} stroke="white" />
									<rect
										x={right ? 270 : 0}
										y={p.labelY - 13}
										width="90"
										height="26"
										rx="8"
										fill={p.color}
										fillOpacity=".21"
									/>
									<text
										x={right ? 315 : 45}
										y={p.labelY + 4}
										textAnchor="middle"
										fontSize={p.name.length >= 5 ? 11 : 12}
										fontWeight="600"
										fill="currentColor"
									>
										{shortName(p.name)} {pct < 1 ? '<1' : Math.round(pct)}%
									</text>
								</>
							)}
						</g>
					);
				})}
				<text x="180" y="97" textAnchor="middle" fontSize="11" fill="currentColor">
					{shortName(focus?.name || '합계')}
				</text>
				<text
					x="180"
					y="113"
					textAnchor="middle"
					fontWeight="bold"
					fontSize="11"
					textLength={(focus?.value ?? total) >= 10000000 ? 77 : undefined}
					lengthAdjust="spacingAndGlyphs"
					fill="currentColor"
				>
					{(focus?.value ?? total).toLocaleString('ko-KR')}원
				</text>
			</svg>
		</div>
	);
}
