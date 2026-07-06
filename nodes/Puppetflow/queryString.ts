type QueryPrimitive = string | number | boolean | null | undefined;
export type QueryValue = QueryPrimitive | QueryValueArray | QueryValueObject;

interface QueryValueArray extends Array<QueryValue> {}

interface QueryValueObject {
	[key: string]: QueryValue;
}

export function appendQueryString(url: string, qs?: Record<string, QueryValue>): string {
	const parts: string[] = [];
	const append = (key: string, value: QueryValue) => {
		if (value === undefined || value === null || value === '') return;

		if (Array.isArray(value)) {
			value.forEach((entry, index) => append(`${key}[${index}]`, entry));
			return;
		}

		if (typeof value === 'object') {
			for (const [childKey, childValue] of Object.entries(value)) {
				append(`${key}[${childKey}]`, childValue);
			}
			return;
		}

		parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
	};

	if (qs) {
		for (const [key, value] of Object.entries(qs)) {
			append(key, value);
		}
	}

	return parts.length > 0 ? `${url}?${parts.join('&')}` : url;
}
