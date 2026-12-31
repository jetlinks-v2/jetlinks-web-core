<template>
	<div
		ref="fullPage"
		:style="styles"
		:class="{
      'full-page-warp': true,
      'full-page-warp--flex': flex,
      scroll: showScroll
    }"
	>
		<slot></slot>
	</div>
</template>

<script setup lang="ts">
import { useResizeObserver } from '@vueuse/core'
import { usePageChromeTarget } from './hooks/usePageChromeTarget'

defineOptions({ name: 'FullPage' })

const props = defineProps({
	extraHeight: {
		type: Number,
		default: 0
	},
	showScroll: {
		type: Boolean,
		default: false
	},
	padding: {
		type: Number,
		default: 24
	},
	fixed: {
		type: Boolean,
		default: true
	},
	margin: {
		type: String,
		default: undefined
	},
	transparentBackground: {
		type: Boolean,
		default: true
	},
	flex: {
		type: Boolean,
		default: false
	}
})

const fullPage = ref<HTMLElement | null>(null)
const chromeTarget = usePageChromeTarget()
const MinHeight = ref('')

const styles = computed(() => {
	let sizeStyle
	if (props.fixed !== false) {
		sizeStyle = {
			height: MinHeight.value || '100%'
		}
	} else {
		sizeStyle = {
			minHeight: MinHeight.value || '100%',
			margin: props.margin || '0 0 1.5rem 0'
		}
	}
	
	return {
		...sizeStyle,
		background: props.transparentBackground ? 'transparent' : '#fff'
	}
})

let mountTimer = 0
let layoutFrame = 0
let resizeFrame = 0

const getTransformTranslateY = (transform: string | undefined): number => {
	if (!transform || transform === 'none') return 0
	const matrix3d = transform.match(/^matrix3d\((.+)\)$/)
	if (matrix3d) {
		const values = matrix3d[1].split(',')
		return parseFloat(values[13] || '0') || 0
	}
	const matrix = transform.match(/^matrix\((.+)\)$/)
	if (matrix) {
		const values = matrix[1].split(',')
		return parseFloat(values[5] || '0') || 0
	}
	return 0
}

const updateHeight = () => {
	if (!fullPage.value) return
	
	let translateY = getTransformTranslateY(window.getComputedStyle(fullPage.value).transform)
	let bottomInset = Math.max(0, parseFloat(window.getComputedStyle(fullPage.value).marginBottom) || 0)

	// 元素 top 不包含自身外边距和祖先的底部间距；同时扣除路由入场等祖先位移，避免过渡期算错高度或撑出整页滚动条。
	for (let ancestor = fullPage.value.parentElement; ancestor; ancestor = ancestor.parentElement) {
		const style = window.getComputedStyle(ancestor)
		translateY += getTransformTranslateY(style.transform)
		bottomInset += parseFloat(style.paddingBottom) || 0
		bottomInset += parseFloat(style.borderBottomWidth) || 0
		bottomInset += Math.max(0, parseFloat(style.marginBottom) || 0)
	}

	const top = fullPage.value.getBoundingClientRect().top - translateY
	const _y = top < 0 ? 0 : top
	const height = Math.ceil(_y + props.extraHeight + Math.max(props.padding, bottomInset))
	
	MinHeight.value = `calc(100vh - ${height}px)`
	
	if (props.flex && props.fixed !== false) {
		window.cancelAnimationFrame(layoutFrame)
		layoutFrame = window.requestAnimationFrame(() => {
			const documentElement = document.documentElement
			const overflowHeight = Math.max(documentElement.scrollHeight - documentElement.clientHeight, 0)
			
			// flex 页面由自身或后代承接滚动；扣除祖先尾部间距，避免根节点出现第二条滚动条。
			if (overflowHeight > 0) {
				MinHeight.value = `calc(100vh - ${height + overflowHeight}px)`
			}
		})
	}
}

const handleResize = () => {
	window.cancelAnimationFrame(resizeFrame)
	resizeFrame = window.requestAnimationFrame(updateHeight)
}

// 面板外页签可能在异步加载后才出现，头部高度变化时重新计算页面可用高度。
if (chromeTarget) useResizeObserver(chromeTarget, handleResize)

onMounted(() => {
	updateHeight()
	mountTimer = window.setTimeout(updateHeight, 10)
	window.addEventListener('resize', handleResize)
})

onBeforeUnmount(() => {
	window.clearTimeout(mountTimer)
	window.cancelAnimationFrame(layoutFrame)
	window.cancelAnimationFrame(resizeFrame)
	window.removeEventListener('resize', handleResize)
})
</script>

<style scoped lang="less">
.full-page-warp {
	&--flex {
		display: flex;
		min-height: 0;
		flex: 1 1 auto;
		flex-direction: column;
		overflow-y: auto;
	}
	&.scroll {
		overflow-y: auto;
	}
}
</style>
