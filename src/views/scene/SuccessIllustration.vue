<template>
  <svg
      width="40"
      height="40"
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      class="success-illustration"
  >
    <circle cx="32" cy="32" r="28" fill="#F0F9FF" />
    <path
        d="M42 22L28 36L22 30"
        stroke="#3B82F6"
        stroke-width="4"
        stroke-linecap="round"
        stroke-linejoin="round"
    />
    <circle cx="48" cy="16" r="3" fill="#60A5FA" />
    <circle cx="12" cy="40" r="2" fill="#93C5FD" />
    <path
        d="M52 44L56 48M56 44L52 48"
        stroke="#BFDBFE"
        stroke-width="2"
        stroke-linecap="round"
    />
    <path
        d="M10 20L14 24M14 20L10 24"
        stroke="#BFDBFE"
        stroke-width="2"
        stroke-linecap="round"
    />
  </svg>
</template>

<style scoped lang="less">
.success-illustration {
  display: block;
  margin-inline: auto;
  margin-bottom: var(--space-1, 0.25rem);
  opacity: 0.8;
  animation: success-illustration-bounce 1s infinite;
}

@keyframes success-illustration-bounce {
  0%,
  100% {
    transform: translateY(-25%);
    animation-timing-function: cubic-bezier(0.8, 0, 1, 1);
  }

  50% {
    transform: none;
    animation-timing-function: cubic-bezier(0, 0, 0.2, 1);
  }
}
</style>
